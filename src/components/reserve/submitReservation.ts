import type { BookingApiResponse, CompletedBooking } from './reserveFlowTypes';

export interface ReservationRequest {
  screeningId: string;
  seats: { seatId: string; ticketTypeId: string }[];
  seatMoveRequestIds: string[];
  buyoutTickets: { requestId: string; ticketTypeId: string }[];
  /** ゲストのときだけ渡す */
  guest: { name: string; email: string } | null;
  /** 応答に座席がないときに出す座席名 */
  fallbackSeatLabels: string[];
}

/** POST して JSON を受け取る */
async function postJson(url: string, body: unknown): Promise<{ ok: boolean; data: BookingApiResponse }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: res.ok, data: (await res.json()) as BookingApiResponse };
}

/** 予約を作って決済し、完了画面に出す内容を返す（失敗したら例外） */
export async function submitReservation(req: ReservationRequest): Promise<CompletedBooking> {
  const created = await postJson('/api/bookings', {
    screeningId: req.screeningId,
    seats: req.seats,
    seatMoveRequestIds: req.seatMoveRequestIds,
    buyoutTickets: req.buyoutTickets,
    ...(req.guest ? { guestName: req.guest.name, guestEmail: req.guest.email } : {}),
  });
  if (!created.ok || !created.data.booking) throw new Error(created.data.error ?? '予約の作成に失敗しました。');
  const booking = created.data.booking;

  const paid = await postJson(`/api/bookings/${booking.id}/payments`, {
    method: 'CREDIT_CARD',
    provider: 'mock',
    // ゲストは予約番号とメールアドレスで本人確認する
    ...(req.guest ? { bookingNumber: booking.bookingNumber, guestEmail: req.guest.email } : {}),
  });
  if (!paid.ok || !paid.data.booking) throw new Error(paid.data.error ?? '決済確定に失敗しました。');

  const result = paid.data.booking;
  return {
    bookingNumber: result.bookingNumber,
    ticketQr: paid.data.ticketQr ?? null,
    seatLabels: result.bookingSeats?.length
      ? result.bookingSeats.map((bs) => `${bs.seat.rowLabel}${bs.seat.seatNumber}`)
      : req.fallbackSeatLabels,
    startTime: result.screening?.startTime ?? '',
    endTime: result.screening?.endTime ?? '',
  };
}
