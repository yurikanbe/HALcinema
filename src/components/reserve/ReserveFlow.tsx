'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import BackButton from '@/components/ui/BackButton';
import {
  TICKET_TYPES,
  MAX_SEATS_PER_BOOKING,
  listReservableDates,
  calcSeatPrice,
  DEFAULT_SEAT_MOVE_FEE,
  PREMIUM_SURCHARGE,
  buildReserveUrl,
  type ScreeningSelection,
  type ReserveShowOption,
  type SeatCell,
} from '@/lib/booking/reserveData';
import {
  normalizeBuyoutRequest,
  screeningUrgencyOf,
  THEATER_THEME,
  type ApiBuyoutRequest,
  type ApprovedBookingSeat,
  type BookingApiResponse,
  type BuyoutRequest,
  type CompletedBooking,
  type ScreeningSeatDetail,
  type SelectedSeat,
  type Step,
} from './reserveFlowTypes';
import ShowStep from './steps/ShowStep';
import SeatStep from './steps/SeatStep';
import TicketStep from './steps/TicketStep';
import BuyoutNoticeStep from './steps/BuyoutNoticeStep';
import ConfirmStep from './steps/ConfirmStep';
import CompleteStep from './steps/CompleteStep';
import s from './ReserveFlow.module.css';

interface ReserveFlowProps {
  initialParams?: {
    movieId?: string;
    theater?: string;
    screen?: string;
    time?: string;
    date?: string;
    format?: string;
  };
}

export default function ReserveFlow({ initialParams }: ReserveFlowProps) {
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();

  const reservableDates = useMemo(() => listReservableDates(), []);
  const [selectedDate, setSelectedDate] = useState(
    initialParams?.date ?? reservableDates[0]?.date ?? '',
  );
  const [showOptions, setShowOptions] = useState<ReserveShowOption[]>([]);
  const [ticketTypes, setTicketTypes] = useState(TICKET_TYPES);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [step, setStep] = useState<Step>('show');
  const [selection, setSelection] = useState<ScreeningSelection | null>(null);
  // 選択中の上映回の交換リクエスト手数料（料金設定の値）
  const seatMoveFee =
    showOptions.find((option) => option.screeningId === selection?.screeningId)?.seatMoveFee ?? DEFAULT_SEAT_MOVE_FEE;
  const [selectedSeats, setSelectedSeats] = useState<SelectedSeat[]>([]);
  const [completed, setCompleted] = useState<CompletedBooking | null>(null);
  const [waitlistBusyId, setWaitlistBusyId] = useState<string | null>(null);
  const [waitlistMessage, setWaitlistMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [seatMessage, setSeatMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestFormError, setGuestFormError] = useState<string | null>(null);
  /** 座席交換リクエスト（PENDING / APPROVED） */
  const [buyoutRequests, setBuyoutRequests] = useState<BuyoutRequest[]>([]);
  const [approvedBookingSeats, setApprovedBookingSeats] = useState<ApprovedBookingSeat[]>([]);
  const [screeningSeats, setScreeningSeats] = useState<ScreeningSeatDetail[]>([]);
  const [loadingScreeningSeats, setLoadingScreeningSeats] = useState(false);
  const [buyoutTargetSeatId, setBuyoutTargetSeatId] = useState<string | null>(null);
  const [isSendingBuyout, setIsSendingBuyout] = useState(false);
  /** 他ユーザーが PENDING の交換リクエストを送っている席 */
  const [blockedBuyoutSeatIds, setBlockedBuyoutSeatIds] = useState<Set<string>>(new Set());
  /** 承認待ち交換席の券種（seatId → ticketTypeId） */
  const [buyoutTicketTypes, setBuyoutTicketTypes] = useState<Record<string, string>>({});

  const hasRestoredFromParams = useRef(false);

  const steps = useMemo(() => {
    const list: { id: Step; label: string }[] = [
      { id: 'show', label: '上映回' },
      { id: 'seats', label: '座席' },
      { id: 'tickets', label: '券種' },
    ];
    if (buyoutRequests.length > 0) {
      list.push({ id: 'buyoutNotice', label: '交換確認' });
    }
    list.push({ id: 'confirm', label: '確認' });
    return list;
  }, [buyoutRequests.length]);

  const screeningUrgency = useMemo(() => screeningUrgencyOf(selection, Date.now()), [selection]);

  const stepNumber = steps.findIndex((item) => item.id === step) + 1;

  useEffect(() => {
    let ignore = false;
    const isInitialLoad = !hasRestoredFromParams.current;
    hasRestoredFromParams.current = true;

    // API の応答が届くまでは一覧を空にする
    setShowOptions([]);

    /** 予約できる上映回を読み込む */
    async function loadApiOptions() {
      setIsLoadingOptions(true);
      try {
        const q = new URLSearchParams();
        if (initialParams?.movieId) q.set('movieId', initialParams.movieId);
        if (selectedDate) q.set('date', selectedDate);
        const res = await fetch(`/api/screenings${q.toString() ? `?${q}` : ''}`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Failed to load screenings');
        const data = (await res.json()) as { screenings?: ReserveShowOption[] };
        const apiOptions = data.screenings ?? [];
        if (ignore) return;
        if (apiOptions.length === 0) {
          setShowOptions([]);
          return;
        }

        setShowOptions(apiOptions);
        setTicketTypes(apiOptions[0].ticketTypes ?? TICKET_TYPES);

        // 上映回の選択は URL から一度だけ復元する
        if (
          isInitialLoad &&
          initialParams?.movieId &&
          initialParams?.theater &&
          initialParams?.screen &&
          initialParams?.time
        ) {
          const matched = apiOptions.find(
            (option) =>
              option.movieId === initialParams.movieId &&
              option.theaterId === initialParams.theater &&
              option.screen === initialParams.screen &&
              option.time === initialParams.time &&
              option.format === initialParams.format,
          );
          if (matched) {
            setSelection(matched);
            setTicketTypes(matched.ticketTypes ?? TICKET_TYPES);
            setStep('seats');
          }
        }
      } catch {
        if (!ignore) {
          // 取得に失敗した場合は空のままにする（誤予約防止のため静的データは表示しない）。
          setShowOptions([]);
          setTicketTypes(TICKET_TYPES);
        }
      } finally {
        if (!ignore) setIsLoadingOptions(false);
      }
    }

    loadApiOptions();
    return () => {
      ignore = true;
    };
  }, [initialParams, selectedDate]);

  /** 上映回の交換リクエストを読み込み直す */
  const refreshBuyoutRequests = useCallback(async (screeningId: string) => {
    try {
      const res = await fetch(`/api/seat-moves?screeningId=${screeningId}`, { cache: 'no-store' });
      const data = (await res.json()) as {
        requests?: ApiBuyoutRequest[];
        blockedSeatLabels?: string[];
        pendingBooking?: {
          bookingSeats: ApprovedBookingSeat[];
        } | null;
        error?: string;
      };
      if (!res.ok) return;
      const active = (data.requests ?? [])
        .filter((item) => item.status === 'PENDING' || item.status === 'APPROVED')
        .map(normalizeBuyoutRequest);
      setBuyoutRequests(active);
      setBlockedBuyoutSeatIds(new Set(data.blockedSeatLabels ?? []));
      setApprovedBookingSeats(data.pendingBooking?.bookingSeats ?? []);
      setBuyoutTicketTypes((prev) => {
        const next = { ...prev };
        const defaultTicketId = ticketTypes[0]?.id ?? 'general';
        for (const req of active.filter((item) => item.status === 'PENDING')) {
          if (!next[req.seatId]) next[req.seatId] = defaultTicketId;
        }
        return next;
      });
    } catch {
      /* ignore */
    }
  }, [ticketTypes]);

  useEffect(() => {
    if (!selection?.screeningId || sessionStatus !== 'authenticated') {
      setBuyoutRequests([]);
      setApprovedBookingSeats([]);
      setBlockedBuyoutSeatIds(new Set());
      return;
    }
    // 予約確定の処理中は読み直さない（作りかけの予約が承諾済みの席に見えるため）
    if (isSubmitting) return;
    refreshBuyoutRequests(selection.screeningId);
    if (step !== 'confirm' && step !== 'buyoutNotice') return;

    const timer = window.setInterval(() => {
      refreshBuyoutRequests(selection.screeningId!);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [selection?.screeningId, sessionStatus, step, isSubmitting, refreshBuyoutRequests]);

  const selectedScreeningId = selection?.screeningId;
  useEffect(() => {
    if (!selectedScreeningId || step !== 'seats') return;
    let ignore = false;

    /** 選択中の上映回の座席を読み込む */
    async function loadSeats() {
      setLoadingScreeningSeats(true);
      try {
        const res = await fetch(`/api/screenings/${selectedScreeningId}/seats`, { cache: 'no-store' });
        const data = (await res.json()) as { seats?: ScreeningSeatDetail[] };
        if (!ignore) setScreeningSeats(data.seats ?? []);
      } catch {
        if (!ignore) setScreeningSeats([]);
      } finally {
        if (!ignore) setLoadingScreeningSeats(false);
      }
    }

    loadSeats();
    return () => {
      ignore = true;
    };
  }, [selectedScreeningId, step]);

  const seatDetailsByLabel = useMemo(() => {
    const map = new Map<string, ScreeningSeatDetail>();
    for (const seat of screeningSeats) {
      map.set(`${seat.rowLabel}${seat.seatNumber}`, seat);
    }
    return map;
  }, [screeningSeats]);

  const seatGrid = useMemo(() => selection?.seats ?? [], [selection]);
  // 座席表の列は、DB の座席に合わせる
  const seatRows = useMemo(() => [...new Set(seatGrid.map((seat) => seat.row))], [seatGrid]);
  const occupied = useMemo(
    () => new Set(seatGrid.filter((seat) => seat.status && seat.status !== 'AVAILABLE').map((seat) => seat.id)),
    [seatGrid],
  );
  const activeBuyouts = buyoutRequests.filter(
    (item) => item.status === 'PENDING' || item.status === 'APPROVED',
  );
  const seatFees = selectedSeats.reduce(
    (sum, item) => sum + calcSeatPriceFromList(item.ticketTypeId, item.seat.isPremium),
    0,
  );
  const approvedSeatFees = approvedBookingSeats.reduce((sum, item) => sum + item.unitPrice, 0);
  const buyoutFeeTotal = activeBuyouts.length * seatMoveFee;

  /** 交換席がプレミアム席か */
  const getBuyoutSeatPremium = (seatLabel: string): boolean => {
    const detail = seatDetailsByLabel.get(seatLabel);
    if (detail) return detail.isPremium;
    return seatGrid.find((seat) => seat.id === seatLabel)?.isPremium ?? false;
  };

  /** 承認待ちの交換席に選んだ券種（未選択なら先頭の券種） */
  const buyoutTicketOf = (seatId: string) => buyoutTicketTypes[seatId] ?? ticketTypes[0]?.id ?? 'general';

  const pendingBuyoutTicketFees = activeBuyouts
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, req) => sum + calcSeatPriceFromList(buyoutTicketOf(req.seatId), getBuyoutSeatPremium(req.seatLabel)), 0);

  const totalAmount = seatFees + approvedSeatFees + buyoutFeeTotal + pendingBuyoutTicketFees;
  const canProceed = selectedSeats.length > 0 || activeBuyouts.length > 0;
  const canPay = canProceed;

  const pendingBuyoutSeatIds = useMemo(
    () => new Set(activeBuyouts.filter((item) => item.status === 'PENDING').map((item) => item.seatId)),
    [activeBuyouts],
  );

  /** 座席の選択を切り替える */
  const toggleSeat = (seat: SeatCell) => {
    if (occupied.has(seat.id)) {
      setSeatMessage('この席はすでに確保されています。別の席をお選びください。');
      return;
    }

    const exists = selectedSeats.find((item) => item.seat.id === seat.id);
    if (exists) {
      setSelectedSeats((prev) => prev.filter((item) => item.seat.id !== seat.id));
      setSeatMessage(null);
      return;
    }

    if (selectedSeats.length >= MAX_SEATS_PER_BOOKING) return;

    setSelectedSeats((prev) => [...prev, { seat, ticketTypeId: ticketTypes[0]?.id ?? 'general' }]);
    setSeatMessage(null);
  };

  /** 座席を押したとき（空席は選択、予約済みは交換リクエストの対象にする） */
  const handleSeatClick = (seat: SeatCell) => {
    const detail = seatDetailsByLabel.get(seat.id);
    const isConfirmed = detail?.status === 'CONFIRMED' && detail.bookingSeatId;
    const isHeld = detail?.status === 'HELD';

    if (isConfirmed) {
      if (sessionStatus !== 'authenticated') {
        setSeatMessage('座席交換リクエストはログインが必要です。別の空席をお選びください。');
        return;
      }
      if (pendingBuyoutSeatIds.has(seat.id)) {
        setBuyoutTargetSeatId(null);
        setSeatMessage(`座席 ${seat.id} への交換リクエストは送信済みです。`);
        return;
      }
      if (blockedBuyoutSeatIds.has(seat.id)) {
        setBuyoutTargetSeatId(null);
        setSeatMessage(`座席 ${seat.id} には他のお客様の交換リクエストが入っています。`);
        return;
      }
      if (screeningUrgency?.kind === 'cutoff') {
        setSeatMessage('上映30分前を過ぎているため、交換リクエストは送信できません。');
        return;
      }
      setBuyoutTargetSeatId(seat.id);
      setSeatMessage(null);
      return;
    }

    if (isHeld || occupied.has(seat.id)) {
      setSeatMessage('この席はすでに確保されています。別の席をお選びください。');
      return;
    }

    setBuyoutTargetSeatId(null);
    toggleSeat(seat);
  };

  /** 交換リクエストを送る */
  const sendBuyoutRequest = async () => {
    if (!selection?.screeningId || !buyoutTargetSeatId || isSendingBuyout) return;
    if (pendingBuyoutSeatIds.has(buyoutTargetSeatId)) {
      setSeatMessage(`座席 ${buyoutTargetSeatId} への交換リクエストは送信済みです。`);
      setBuyoutTargetSeatId(null);
      return;
    }
    const detail = seatDetailsByLabel.get(buyoutTargetSeatId);
    if (!detail?.bookingSeatId) return;

    setIsSendingBuyout(true);
    setSeatMessage(null);
    try {
      const res = await fetch('/api/seat-moves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screeningId: selection.screeningId,
          targetBookingSeatId: detail.bookingSeatId,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (res.status === 409) {
        await refreshBuyoutRequests(selection.screeningId);
        throw new Error(data.error ?? 'この席にはすでに交換リクエストが入っています。');
      }
      if (!res.ok) throw new Error(data.error ?? '交換リクエストの送信に失敗しました。');
      setBuyoutTargetSeatId(null);
      await refreshBuyoutRequests(selection.screeningId);
      setSeatMessage('交換リクエストを送信しました。先約者の承諾をお待ちください。');
    } catch (error) {
      setSeatMessage(error instanceof Error ? error.message : '交換リクエストの送信に失敗しました。');
    } finally {
      setIsSendingBuyout(false);
    }
  };

  /** 交換リクエストを取り消す */
  const cancelBuyoutRequest = async (requestId: string) => {
    if (!selection?.screeningId || !requestId) {
      setSeatMessage('リクエストIDが取得できませんでした。ページを更新してください。');
      return;
    }
    try {
      const res = await fetch(`/api/seat-moves/${requestId}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? '取り消しに失敗しました。');
      await refreshBuyoutRequests(selection.screeningId);
    } catch (error) {
      setSeatMessage(error instanceof Error ? error.message : '取り消しに失敗しました。');
    }
  };

  /** 座席の券種を変える */
  const updateTicketType = (seatId: string, ticketTypeId: string) => {
    setSelectedSeats((prev) =>
      prev.map((item) => (item.seat.id === seatId ? { ...item, ticketTypeId } : item)),
    );
  };

  /** 交換席の券種を変える */
  const updateBuyoutTicketType = (seatId: string, ticketTypeId: string) => {
    setBuyoutTicketTypes((prev) => ({ ...prev, [seatId]: ticketTypeId }));
  };

  /** 画面の券種 ID を DB の ID にする */
  function resolveTicketTypeDbId(ticketTypeId: string): string {
    const ticket = ticketTypes.find((t) => t.id === ticketTypeId);
    return ticket?.dbId ?? ticketTypeId;
  }

  /** 座席1席の料金 */
  function calcSeatPriceFromList(ticketTypeId: string, isPremium: boolean): number {
    const ticket = ticketTypes.find((t) => t.id === ticketTypeId) ?? TICKET_TYPES.find((t) => t.id === ticketTypeId);
    if (!ticket) return calcSeatPrice(ticketTypeId, isPremium);
    return ticket.basePrice + (isPremium ? PREMIUM_SURCHARGE : 0);
  }

  /** 予約して決済する */
  const handleComplete = async () => {
    if (!selection || isSubmitting) return;

    if (!canPay) {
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
      .map((item) => ({
        seatId: item.seat.dbId!,
        ticketTypeId: item.ticketTypeId,
      }));

    if (selectedSeats.length > 0 && apiSeats.length !== selectedSeats.length) {
      setSeatMessage('座席情報を取得できませんでした。上映回を選び直してください。');
      setStep('seats');
      return;
    }

    const isLoggedIn = sessionStatus === 'authenticated' && !!session?.user;
    if (!isLoggedIn) {
      if (!guestName.trim() || !guestEmail.trim()) {
        setGuestFormError('ご予約者様のお名前とメールアドレスを入力してください。');
        return;
      }
    }
    setGuestFormError(null);

    setIsSubmitting(true);
    try {
      const bookingRes = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screeningId: selection.screeningId,
          seats: apiSeats,
          seatMoveRequestIds: activeBuyouts
            .map((item) => item.requestId)
            .filter((id) => /^[1-9]\d*$/.test(id)),
          buyoutTickets: activeBuyouts
            .filter((item) => item.status === 'PENDING')
            .map((item) => ({
              requestId: item.requestId,
              ticketTypeId: resolveTicketTypeDbId(buyoutTicketOf(item.seatId)),
            })),
          ...(isLoggedIn ? {} : { guestName: guestName.trim(), guestEmail: guestEmail.trim() }),
        }),
      });
      const bookingData = (await bookingRes.json()) as BookingApiResponse;
      if (!bookingRes.ok || !bookingData.booking) {
        throw new Error(bookingData.error ?? '予約の作成に失敗しました。');
      }

      const paymentRes = await fetch(`/api/bookings/${bookingData.booking.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method: 'CREDIT_CARD',
          provider: 'mock',
          // ゲストは予約番号とメールアドレスで本人確認する
          ...(isLoggedIn ? {} : { bookingNumber: bookingData.booking.bookingNumber, guestEmail: guestEmail.trim() }),
        }),
      });
      const paymentData = (await paymentRes.json()) as BookingApiResponse;
      if (!paymentRes.ok || !paymentData.booking) {
        throw new Error(paymentData.error ?? '決済確定に失敗しました。');
      }

      const paid = paymentData.booking;
      setCompleted({
        bookingNumber: paid.bookingNumber,
        ticketCode: paymentData.ticketCode ?? '',
        seatLabels: paid.bookingSeats?.length
          ? paid.bookingSeats.map((bs) => `${bs.seat.rowLabel}${bs.seat.seatNumber}`)
          : selectedSeats.map((item) => item.seat.id),
        startTime: paid.screening?.startTime ?? '',
        endTime: paid.screening?.endTime ?? '',
      });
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
    if (next === 'buyoutNotice' && buyoutRequests.length === 0) {
      setStep('confirm');
      return;
    }
    setStep(next);
  };

  /** 確認ステップへ進む */
  const goToConfirmStep = () => {
    if (buyoutRequests.length > 0) goToStep('buyoutNotice');
    else goToStep('confirm');
  };

  /** 上映回を選んで座席の選択へ進む */
  /** 満席の上映回の空き待ちを登録・取り消しする */
  const toggleWaitlist = async (option: ReserveShowOption) => {
    if (!option.screeningId) return;
    const screeningId = option.screeningId;
    const joining = !option.waitlisted;
    setWaitlistBusyId(screeningId);
    setWaitlistMessage(null);
    try {
      const res = await fetch(`/api/screenings/${screeningId}/waitlist`, { method: joining ? 'POST' : 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? '空き待ちの操作に失敗しました');
      setShowOptions((options) =>
        options.map((item) => (item.screeningId === screeningId ? { ...item, waitlisted: joining } : item)),
      );
      setWaitlistMessage(
        joining
          ? `${option.time} の回の空き待ちに登録しました。空席が出たら通知とメールでお知らせします。`
          : `${option.time} の回の空き待ちを取り消しました。`,
      );
    } catch (error) {
      setWaitlistMessage(error instanceof Error ? error.message : '空き待ちの操作に失敗しました');
    } finally {
      setWaitlistBusyId(null);
    }
  };

  const selectShow = (option: ReserveShowOption) => {
    setSelection(option);
    setTicketTypes(option.ticketTypes ?? TICKET_TYPES);
    setSelectedSeats([]);
    setBuyoutRequests([]);
    setApprovedBookingSeats([]);
    setBuyoutTargetSeatId(null);
    setSeatMessage(null);
    router.replace(buildReserveUrl(option));
    setStep('seats');
  };

  const themeClass = selection ? THEATER_THEME[selection.theaterId] : '';
  const isAuthenticated = sessionStatus === 'authenticated';
  const pricing = {
    seatMoveFee,
    ticketTypes,
    selectedSeats,
    activeBuyouts,
    approvedBookingSeats,
    buyoutTicketOf,
    isBuyoutPremium: getBuyoutSeatPremium,
    priceOf: calcSeatPriceFromList,
    totalAmount,
  };

  return (
    <div className={s.flow}>
      {step !== 'complete' && (
        <div className={s.backRow}>
          <BackButton className={s.backBtn} />
        </div>
      )}

      {step !== 'complete' && (
        <div className={s.stepper}>
          {steps.map((item, index) => {
            const isActive = step === item.id;
            const isDone = index < stepNumber - 1;
            return (
              <div key={item.id} className={s.stepperItem}>
                <div
                  className={`${s.stepperDot}${isActive ? ` ${s.stepperDotActive}` : ''}${isDone ? ` ${s.stepperDotDone}` : ''}`}
                >
                  {index + 1}
                </div>
                <span className={`${s.stepperLabel}${isActive ? ` ${s.stepperLabelActive}` : ''}`}>{item.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {step === 'show' && (
        <ShowStep
          reservableDates={reservableDates}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          isLoading={isLoadingOptions}
          showOptions={showOptions}
          onSelectShow={selectShow}
          isAuthenticated={isAuthenticated}
          waitlistBusyId={waitlistBusyId}
          waitlistMessage={waitlistMessage}
          onToggleWaitlist={toggleWaitlist}
        />
      )}

      {step === 'seats' && selection && (
        <SeatStep
          selection={selection}
          themeClass={themeClass}
          seatMoveFee={seatMoveFee}
          isAuthenticated={isAuthenticated}
          urgency={screeningUrgency}
          loadingSeats={loadingScreeningSeats}
          seatMessage={seatMessage}
          seatGrid={seatGrid}
          seatRows={seatRows}
          seatDetailsByLabel={seatDetailsByLabel}
          occupied={occupied}
          selectedSeats={selectedSeats}
          activeBuyouts={activeBuyouts}
          pendingBuyoutSeatIds={pendingBuyoutSeatIds}
          blockedBuyoutSeatIds={blockedBuyoutSeatIds}
          buyoutTargetSeatId={buyoutTargetSeatId}
          isSendingBuyout={isSendingBuyout}
          canProceed={canProceed}
          onSeatClick={handleSeatClick}
          onClearBuyoutTarget={() => setBuyoutTargetSeatId(null)}
          onSendBuyout={sendBuyoutRequest}
          onCancelBuyout={cancelBuyoutRequest}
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
          onChangeBuyoutTicket={updateBuyoutTicketType}
          onBack={() => setStep('seats')}
          onNext={goToConfirmStep}
        />
      )}

      {step === 'buyoutNotice' && selection && buyoutRequests.length > 0 && (
        <BuyoutNoticeStep
          themeClass={themeClass}
          stepNumber={stepNumber}
          seatMoveFee={seatMoveFee}
          urgency={screeningUrgency}
          buyoutRequests={buyoutRequests}
          onCancelBuyout={cancelBuyoutRequest}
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
          hasBuyoutRequests={buyoutRequests.length > 0}
          isSubmitting={isSubmitting}
          canPay={canPay}
          onBack={() => setStep(buyoutRequests.length > 0 ? 'buyoutNotice' : 'tickets')}
          onSubmit={handleComplete}
        />
      )}

      {step === 'complete' && selection && completed && (
        <CompleteStep
          selection={selection}
          completed={completed}
          isAuthenticated={isAuthenticated}
        />
      )}
    </div>
  );
}
