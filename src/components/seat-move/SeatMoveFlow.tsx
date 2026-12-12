'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import shared from '@/styles/shared.module.css';
import { formatYen } from '@/lib/booking/reserveData';
import type { BookingView, SeatMoveRequestView } from '@/lib/booking/bookingTypes';
import s from './SeatMoveFlow.module.css';
import { formatJstMonthDay, formatJstTime } from '@/lib/jstDate';

const SEAT_MOVE_FLASH_KEY = 'seatMoveFlashMessage';

// 承諾・お断りの途中の段階
type RespondStep = 'choose' | 'pick-seat' | 'confirm-cancel' | 'confirm-decline';

interface ScreeningSeat {
  id: string;
  rowLabel: string;
  seatNumber: number;
  status: 'AVAILABLE' | 'HELD' | 'CONFIRMED';
}

/** 座席の表示名（A1 など） */
function seatLabel(row: string, number: number): string {
  return `${row}${number}`;
}

/** 予約の席をまとめた表示名 */
function bookingSeatsLabel(booking: BookingView): string {
  return booking.bookingSeats.map((seat) => seatLabel(seat.seat.rowLabel, seat.seat.seatNumber)).join('・');
}

/** 予約に届いている承認待ちのリクエスト */
function pendingRequests(booking: BookingView): SeatMoveRequestView[] {
  return booking.targetedSeatMoves?.filter((item) => item.status === 'PENDING') ?? [];
}

interface SeatMoveFlowProps {
  bookings: BookingView[];
  initialBookingId?: string;
}

/** 届いた座席交換リクエストの確認と応答 */
export default function SeatMoveFlow({ bookings, initialBookingId }: SeatMoveFlowProps) {
  const [activeBookingId, setActiveBookingId] = useState<string | null>(() => {
    if (initialBookingId && bookings.some((b) => b.id === initialBookingId)) return initialBookingId;
    return (bookings.find((b) => pendingRequests(b).length > 0) ?? bookings[0])?.id ?? null;
  });
  const [seats, setSeats] = useState<ScreeningSeat[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [openRequestId, setOpenRequestId] = useState<string | null>(null);
  const [step, setStep] = useState<RespondStep | null>(null);
  const [pickedSeatId, setPickedSeatId] = useState<string | null>(null);

  const activeBooking = useMemo(
    () => bookings.find((item) => item.id === activeBookingId) ?? bookings[0] ?? null,
    [bookings, activeBookingId],
  );

  /** 応答の途中の状態を閉じる */
  const closeRespond = () => {
    setOpenRequestId(null);
    setStep(null);
    setPickedSeatId(null);
  };

  /** 応答の段階を開く */
  const openRespond = (requestId: string, next: RespondStep) => {
    setOpenRequestId(requestId);
    setStep(next);
    setPickedSeatId(null);
  };

  /** 上映回の座席の状態を読み込む */
  const loadSeats = useCallback(async (screeningId: string) => {
    try {
      const res = await fetch(`/api/screenings/${screeningId}/seats`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '座席情報の取得に失敗しました。');
      setSeats(data.seats);
    } catch (err) {
      setError(err instanceof Error ? err.message : '座席情報の取得に失敗しました。');
    }
  }, []);

  useEffect(() => {
    if (!activeBooking?.screening.id) return;
    loadSeats(activeBooking.screening.id);
  }, [activeBooking?.screening.id, loadSeats]);

  useEffect(() => {
    const flash = sessionStorage.getItem(SEAT_MOVE_FLASH_KEY);
    if (!flash) return;
    sessionStorage.removeItem(SEAT_MOVE_FLASH_KEY);
    setMessage(flash);
  }, []);

  const incoming = activeBooking ? pendingRequests(activeBooking) : [];

  // 移動先に選べる席（空席のみ。埋まっている席は API が受け付けない）
  const selectableSeats = useMemo(() => seats.filter((seat) => seat.status === 'AVAILABLE'), [seats]);

  /** 交換リクエストに応答する */
  const respond = async (
    requestId: string,
    action: 'decline' | 'approve_reseat' | 'approve_cancel',
    newSeatId?: string,
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/seat-moves/${requestId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, newSeatId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '処理に失敗しました。');
      const done =
        action === 'decline'
          ? 'リクエストをお断りしました。'
          : action === 'approve_reseat'
            ? '交換を承諾し、席を移動しました。'
            : '交換を承諾し、この席の予約を取り消しました。';
      sessionStorage.setItem(SEAT_MOVE_FLASH_KEY, done);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : '処理に失敗しました。');
      setSubmitting(false);
    }
  };

  if (bookings.length === 0) {
    return (
      <div className={s.empty}>
        <p className={s.emptyTitle}>上映前の予約はありません</p>
        <p className={s.emptyText}>交換リクエストは、決済済みで上映前の予約に届きます。</p>
        <Link href="/mypage/history" className={shared.btn}>
          予約履歴
        </Link>
      </div>
    );
  }

  return (
    <div className={s.flow}>
      {bookings.length > 1 && (
        <div className={s.bookingTabs} role="tablist" aria-label="予約">
          {bookings.map((booking) => {
            const count = pendingRequests(booking).length;
            const active = booking.id === activeBooking?.id;
            return (
              <button
                key={booking.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`${s.bookingTab} ${active ? s.bookingTabActive : ''}`}
                onClick={() => {
                  setActiveBookingId(booking.id);
                  setMessage(null);
                  setError(null);
                  closeRespond();
                }}
              >
                <span className={s.bookingTabTitle}>{booking.screening.movie.titleJa}</span>
                <span className={s.bookingTabMeta}>
                  {formatJstMonthDay(booking.screening.startTime)} {formatJstTime(booking.screening.startTime)}・
                  {bookingSeatsLabel(booking)}
                </span>
                {count > 0 && <span className={s.bookingTabBadge}>{count}</span>}
              </button>
            );
          })}
        </div>
      )}

      {activeBooking && (
        <div className={s.summary}>
          <div className={s.summaryTitle}>{activeBooking.screening.movie.titleJa}</div>
          <div className={s.summaryMeta}>
            {formatJstMonthDay(activeBooking.screening.startTime)} {formatJstTime(activeBooking.screening.startTime)} 開始・
            {activeBooking.screening.screen.conceptName}
          </div>
          <div className={s.summarySeats}>
            <span className={s.summarySeatsLabel}>あなたの席</span>
            {bookingSeatsLabel(activeBooking)}
          </div>
        </div>
      )}

      {message && <div className={s.messageSuccess} role="status">{message}</div>}
      {error && <div className={s.messageError} role="alert">{error}</div>}

      <h2 className={s.listTitle}>
        届いたリクエスト
        <span className={s.listCount}>{incoming.length}件</span>
      </h2>

      {incoming.length === 0 ? (
        <p className={s.listEmpty}>いま届いているリクエストはありません。</p>
      ) : (
        <ul className={s.requestList}>
          {incoming.map((request) => {
            const target = seatLabel(request.targetBookingSeat.seat.rowLabel, request.targetBookingSeat.seat.seatNumber);
            const isOpen = openRequestId === request.id;

            return (
              <li key={request.id} className={s.request}>
                <div className={s.requestMain}>
                  <div className={s.requestSeat}>
                    <span className={s.requestSeatLabel}>希望の席</span>
                    {target}
                  </div>
                  <div className={s.requestBody}>
                    <div className={s.requestReward}>
                      承諾で <strong>{formatYen(request.cashbackAmount)}</strong> キャッシュバック
                    </div>
                    <div className={s.requestDate}>
                      {formatJstMonthDay(request.requestedAt)} {formatJstTime(request.requestedAt)} 受付
                    </div>
                  </div>
                  {!isOpen && (
                    <div className={s.requestActions}>
                      <button
                        type="button"
                        className={`${shared.btn} ${shared.btnSolid}`}
                        onClick={() => openRespond(request.id, 'choose')}
                      >
                        承諾する
                      </button>
                      <button type="button" className={shared.btn} onClick={() => openRespond(request.id, 'confirm-decline')}>
                        お断りする
                      </button>
                    </div>
                  )}
                </div>

                {isOpen && step === 'choose' && (
                  <div className={s.respond}>
                    <p className={s.respondLead}>{target} 席を譲ったあと、どうしますか？</p>
                    <div className={s.options}>
                      <button type="button" className={s.option} onClick={() => setStep('pick-seat')}>
                        <span className={s.optionTitle}>別の席に移る</span>
                        <span className={s.optionText}>空いている席を選んで、この上映をそのままご覧いただけます。</span>
                      </button>
                      <button type="button" className={s.option} onClick={() => setStep('confirm-cancel')}>
                        <span className={s.optionTitle}>この席の予約を取り消す</span>
                        <span className={s.optionText}>{target} 席の予約がなくなります。</span>
                      </button>
                    </div>
                    <button type="button" className={s.textBtn} onClick={closeRespond}>
                      やめる
                    </button>
                  </div>
                )}

                {isOpen && step === 'pick-seat' && (
                  <div className={s.respond}>
                    <p className={s.respondLead}>移る席を選んでください。</p>
                    {selectableSeats.length === 0 ? (
                      <p className={s.listEmpty}>選べる空席がありません。</p>
                    ) : (
                      <div className={s.seatGrid}>
                        {selectableSeats.map((seat) => (
                          <button
                            key={seat.id}
                            type="button"
                            aria-pressed={pickedSeatId === seat.id}
                            className={`${s.seatBtn} ${pickedSeatId === seat.id ? s.seatBtnActive : ''}`}
                            onClick={() => setPickedSeatId(seat.id)}
                          >
                            {seatLabel(seat.rowLabel, seat.seatNumber)}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className={s.requestActions}>
                      <button
                        type="button"
                        className={`${shared.btn} ${shared.btnSolid}`}
                        disabled={!pickedSeatId || submitting}
                        onClick={() => pickedSeatId && respond(request.id, 'approve_reseat', pickedSeatId)}
                      >
                        この席に移って承諾
                      </button>
                      <button type="button" className={s.textBtn} onClick={() => setStep('choose')}>
                        戻る
                      </button>
                    </div>
                  </div>
                )}

                {isOpen && step === 'confirm-cancel' && (
                  <div className={s.respond}>
                    <p className={s.respondLead}>{target} 席の予約を取り消して、交換を承諾します。よろしいですか？</p>
                    <div className={s.requestActions}>
                      <button
                        type="button"
                        className={`${shared.btn} ${shared.btnSolid}`}
                        disabled={submitting}
                        onClick={() => respond(request.id, 'approve_cancel')}
                      >
                        取り消して承諾
                      </button>
                      <button type="button" className={s.textBtn} onClick={() => setStep('choose')}>
                        戻る
                      </button>
                    </div>
                  </div>
                )}

                {isOpen && step === 'confirm-decline' && (
                  <div className={s.respond}>
                    <p className={s.respondLead}>このリクエストをお断りしますか？</p>
                    <div className={s.requestActions}>
                      <button
                        type="button"
                        className={`${shared.btn} ${shared.btnSolid}`}
                        disabled={submitting}
                        onClick={() => respond(request.id, 'decline')}
                      >
                        お断りする
                      </button>
                      <button type="button" className={s.textBtn} onClick={closeRespond}>
                        やめる
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
