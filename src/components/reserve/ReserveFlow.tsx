'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import BackButton from '@/components/ui/BackButton';
import {
  TICKET_TYPES,
  MAX_SEATS_PER_BOOKING,
  listReservableDates,
  DEFAULT_SEAT_MOVE_FEE,
  buildReserveUrl,
  type ScreeningSelection,
  type ReserveShowOption,
  type SeatCell,
} from '@/lib/booking/reserveData';
import {
  screeningUrgencyOf,
  THEATER_THEME,
  type CompletedBooking,
  type ReserveInitialParams,
  type SelectedSeat,
  type Step,
} from './reserveFlowTypes';
import ShowStep from './steps/ShowStep';
import SeatStep from './steps/SeatStep';
import TicketStep from './steps/TicketStep';
import BuyoutNoticeStep from './steps/BuyoutNoticeStep';
import ConfirmStep from './steps/ConfirmStep';
import CompleteStep from './steps/CompleteStep';
import ReserveStepper from './ReserveStepper';
import { useShowOptions } from './hooks/useShowOptions';
import { useScreeningSeats } from './hooks/useScreeningSeats';
import { useBuyoutRequests } from './hooks/useBuyoutRequests';
import { useWaitlist } from './hooks/useWaitlist';
import { seatPriceOf, ticketDbIdOf } from './reservePricing';
import { submitReservation } from './submitReservation';
import s from './ReserveFlow.module.css';

/** 座席予約の手続き全体（上映回・座席・券種・確認・完了） */
export default function ReserveFlow({ initialParams }: { initialParams?: ReserveInitialParams }) {
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const isAuthenticated = sessionStatus === 'authenticated';

  const reservableDates = useMemo(() => listReservableDates(), []);
  const [selectedDate, setSelectedDate] = useState(initialParams?.date ?? reservableDates[0]?.date ?? '');
  const [ticketTypes, setTicketTypes] = useState(TICKET_TYPES);
  const [step, setStep] = useState<Step>('show');
  const [selection, setSelection] = useState<ScreeningSelection | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<SelectedSeat[]>([]);
  const [completed, setCompleted] = useState<CompletedBooking | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [seatMessage, setSeatMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestFormError, setGuestFormError] = useState<string | null>(null);

  /** URL の上映回を選び直して、座席の選択から始める */
  const restoreShow = useCallback((option: ReserveShowOption) => {
    setSelection(option);
    setTicketTypes(option.ticketTypes ?? TICKET_TYPES);
    setStep('seats');
  }, []);
  const shows = useShowOptions(initialParams, selectedDate, setTicketTypes, restoreShow);
  const waitlist = useWaitlist(shows.setShowOptions);
  const seats = useScreeningSeats(selection?.screeningId, step === 'seats');
  const screeningUrgency = useMemo(() => screeningUrgencyOf(selection, Date.now()), [selection]);
  const defaultTicketId = ticketTypes[0]?.id ?? 'general';
  const buyout = useBuyoutRequests({
    screeningId: selection?.screeningId,
    isAuthenticated,
    step,
    paused: isSubmitting,
    isCutoff: screeningUrgency?.kind === 'cutoff',
    defaultTicketId,
    seatDetailsByLabel: seats.byLabel,
    setMessage: setSeatMessage,
  });
  const hasBuyouts = buyout.requests.length > 0;

  // 選択中の上映回の交換リクエスト手数料（料金設定の値）
  const seatMoveFee =
    shows.showOptions.find((option) => option.screeningId === selection?.screeningId)?.seatMoveFee ?? DEFAULT_SEAT_MOVE_FEE;

  const steps = useMemo(
    () => [
      { id: 'show' as const, label: '上映回' },
      { id: 'seats' as const, label: '座席' },
      { id: 'tickets' as const, label: '券種' },
      ...(hasBuyouts ? [{ id: 'buyoutNotice' as const, label: '交換確認' }] : []),
      { id: 'confirm' as const, label: '確認' },
    ],
    [hasBuyouts],
  );
  const stepNumber = steps.findIndex((item) => item.id === step) + 1;

  const seatGrid = useMemo(() => selection?.seats ?? [], [selection]);
  // 座席表の列は、DB の座席に合わせる
  const seatRows = useMemo(() => [...new Set(seatGrid.map((seat) => seat.row))], [seatGrid]);
  const occupied = useMemo(
    () => new Set(seatGrid.filter((seat) => seat.status && seat.status !== 'AVAILABLE').map((seat) => seat.id)),
    [seatGrid],
  );

  /** 座席1席の料金 */
  const priceOf = (ticketTypeId: string, isPremium: boolean) => seatPriceOf(ticketTypes, ticketTypeId, isPremium);

  /** 交換席がプレミアム席か */
  const isBuyoutPremium = (seatLabel: string): boolean =>
    seats.byLabel.get(seatLabel)?.isPremium ?? seatGrid.find((seat) => seat.id === seatLabel)?.isPremium ?? false;

  const seatFees = selectedSeats.reduce((sum, item) => sum + priceOf(item.ticketTypeId, item.seat.isPremium), 0);
  const approvedSeatFees = buyout.approvedSeats.reduce((sum, item) => sum + item.unitPrice, 0);
  const buyoutFeeTotal = buyout.requests.length * seatMoveFee;
  const pendingBuyoutTicketFees = buyout.requests
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, req) => sum + priceOf(buyout.ticketOf(req.seatId), isBuyoutPremium(req.seatLabel)), 0);
  const totalAmount = seatFees + approvedSeatFees + buyoutFeeTotal + pendingBuyoutTicketFees;
  const canProceed = selectedSeats.length > 0 || hasBuyouts;

  /** 空席の選択を切り替える */
  const toggleSeat = (seat: SeatCell) => {
    if (selectedSeats.some((item) => item.seat.id === seat.id)) {
      setSelectedSeats((prev) => prev.filter((item) => item.seat.id !== seat.id));
      setSeatMessage(null);
      return;
    }
    if (selectedSeats.length >= MAX_SEATS_PER_BOOKING) return;
    setSelectedSeats((prev) => [...prev, { seat, ticketTypeId: defaultTicketId }]);
    setSeatMessage(null);
  };

  /** 座席を押したとき（空席は選択、予約済みは交換リクエストの対象にする） */
  const handleSeatClick = (seat: SeatCell) => {
    const detail = seats.byLabel.get(seat.id);
    if (detail?.status === 'CONFIRMED' && detail.bookingSeatId) {
      buyout.pickTarget(seat.id);
      return;
    }
    if (detail?.status === 'HELD' || occupied.has(seat.id)) {
      setSeatMessage('この席はすでに確保されています。別の席をお選びください。');
      return;
    }
    buyout.clearTarget();
    toggleSeat(seat);
  };

  /** 座席の券種を変える */
  const updateTicketType = (seatId: string, ticketTypeId: string) => {
    setSelectedSeats((prev) => prev.map((item) => (item.seat.id === seatId ? { ...item, ticketTypeId } : item)));
  };

  /** 予約して決済する */
  const handleComplete = async () => {
    if (!selection || isSubmitting) return;
    if (!canProceed) {
      setSeatMessage('決済できる内容がありません。座席を選択するか、交換リクエストを送信してください。');
      return;
    }
    if (!selection.screeningId) {
      setSeatMessage('座席情報を取得できませんでした。上映回を選び直してください。');
      setStep('show');
      return;
    }
    const apiSeats = selectedSeats
      .filter((item) => item.seat.dbId)
      .map((item) => ({ seatId: item.seat.dbId!, ticketTypeId: item.ticketTypeId }));
    if (apiSeats.length !== selectedSeats.length) {
      setSeatMessage('座席情報を取得できませんでした。上映回を選び直してください。');
      setStep('seats');
      return;
    }
    const isLoggedIn = isAuthenticated && !!session?.user;
    if (!isLoggedIn && (!guestName.trim() || !guestEmail.trim())) {
      setGuestFormError('ご予約者様のお名前とメールアドレスを入力してください。');
      return;
    }
    setGuestFormError(null);

    setIsSubmitting(true);
    try {
      setCompleted(
        await submitReservation({
          screeningId: selection.screeningId,
          seats: apiSeats,
          seatMoveRequestIds: buyout.requests.map((item) => item.requestId).filter((id) => /^[1-9]\d*$/.test(id)),
          buyoutTickets: buyout.requests
            .filter((item) => item.status === 'PENDING')
            .map((item) => ({ requestId: item.requestId, ticketTypeId: ticketDbIdOf(ticketTypes, buyout.ticketOf(item.seatId)) })),
          guest: isLoggedIn ? null : { name: guestName.trim(), email: guestEmail.trim() },
          fallbackSeatLabels: selectedSeats.map((item) => item.seat.id),
        }),
      );
      setStep('complete');
    } catch (error) {
      setSeatMessage(error instanceof Error ? error.message : '予約処理に失敗しました。');
      setStep('seats');
    } finally {
      setIsSubmitting(false);
    }
  };

  /** 指定のステップへ進む */
  const goToStep = (next: Step) => {
    if (next === 'seats' && !selection) return;
    if ((next === 'tickets' || next === 'buyoutNotice' || next === 'confirm') && !canProceed) return;
    setStep(next === 'buyoutNotice' && !hasBuyouts ? 'confirm' : next);
  };

  /** 上映回を選んで座席の選択へ進む */
  const selectShow = (option: ReserveShowOption) => {
    setSelection(option);
    setTicketTypes(option.ticketTypes ?? TICKET_TYPES);
    setSelectedSeats([]);
    buyout.reset();
    setSeatMessage(null);
    router.replace(buildReserveUrl(option));
    setStep('seats');
  };

  const themeClass = selection ? THEATER_THEME[selection.theaterId] : '';
  const pricing = {
    seatMoveFee,
    ticketTypes,
    selectedSeats,
    activeBuyouts: buyout.requests,
    approvedBookingSeats: buyout.approvedSeats,
    buyoutTicketOf: buyout.ticketOf,
    isBuyoutPremium,
    priceOf,
    totalAmount,
  };

  return (
    <div className={s.flow}>
      {step !== 'complete' && (
        <>
          <div className={s.backRow}>
            <BackButton className={s.backBtn} />
          </div>
          <ReserveStepper steps={steps} step={step} />
        </>
      )}

      {step === 'show' && (
        <ShowStep
          reservableDates={reservableDates}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          isLoading={shows.isLoading}
          showOptions={shows.showOptions}
          onSelectShow={selectShow}
          isAuthenticated={isAuthenticated}
          waitlistBusyId={waitlist.busyId}
          waitlistMessage={waitlist.message}
          onToggleWaitlist={waitlist.toggle}
        />
      )}

      {step === 'seats' && selection && (
        <SeatStep
          selection={selection}
          themeClass={themeClass}
          seatMoveFee={seatMoveFee}
          isAuthenticated={isAuthenticated}
          urgency={screeningUrgency}
          loadingSeats={seats.isLoading}
          seatMessage={seatMessage}
          seatGrid={seatGrid}
          seatRows={seatRows}
          seatDetailsByLabel={seats.byLabel}
          occupied={occupied}
          selectedSeats={selectedSeats}
          activeBuyouts={buyout.requests}
          pendingBuyoutSeatIds={buyout.pendingSeatIds}
          blockedBuyoutSeatIds={buyout.blockedSeatIds}
          buyoutTargetSeatId={buyout.targetSeatId}
          isSendingBuyout={buyout.isSending}
          canProceed={canProceed}
          onSeatClick={handleSeatClick}
          onClearBuyoutTarget={buyout.clearTarget}
          onSendBuyout={buyout.send}
          onCancelBuyout={buyout.cancel}
          onBack={() => setStep('show')}
          onNext={() => goToStep('tickets')}
        />
      )}

      {step === 'tickets' && selection && (
        <TicketStep
          {...pricing}
          themeClass={themeClass}
          pendingBuyoutTicketFees={pendingBuyoutTicketFees}
          onChangeSeatTicket={updateTicketType}
          onChangeBuyoutTicket={buyout.setTicketOf}
          onBack={() => setStep('seats')}
          onNext={() => goToStep(hasBuyouts ? 'buyoutNotice' : 'confirm')}
        />
      )}

      {step === 'buyoutNotice' && selection && hasBuyouts && (
        <BuyoutNoticeStep
          themeClass={themeClass}
          stepNumber={stepNumber}
          seatMoveFee={seatMoveFee}
          urgency={screeningUrgency}
          buyoutRequests={buyout.requests}
          onCancelBuyout={buyout.cancel}
          onBack={() => setStep('tickets')}
          onNext={() => goToStep('confirm')}
        />
      )}

      {step === 'confirm' && selection && (
        <ConfirmStep
          {...pricing}
          themeClass={themeClass}
          stepNumber={stepNumber}
          selection={selection}
          isAuthenticated={isAuthenticated}
          guest={{ name: guestName, email: guestEmail, error: guestFormError }}
          onGuestChange={(field, value) => (field === 'name' ? setGuestName(value) : setGuestEmail(value))}
          hasBuyoutRequests={hasBuyouts}
          isSubmitting={isSubmitting}
          canPay={canProceed}
          onBack={() => setStep(hasBuyouts ? 'buyoutNotice' : 'tickets')}
          onSubmit={handleComplete}
        />
      )}

      {step === 'complete' && selection && completed && (
        <CompleteStep selection={selection} completed={completed} isAuthenticated={isAuthenticated} />
      )}
    </div>
  );
}
