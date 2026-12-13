import type { ScreeningSelection, SeatCell } from '@/lib/booking/reserveData';
import type { TheaterId } from '@/lib/site/theaterConfig';
import type { TicketQrData } from '@/lib/booking/ticketQr';
import s from './ReserveFlow.module.css';

// 予約の手続きの段階
export type Step = 'show' | 'seats' | 'tickets' | 'buyoutNotice' | 'confirm' | 'complete';

// 画面で扱う座席交換リクエスト
export interface BuyoutRequest {
  seatId: string;
  requestId: string;
  targetBookingSeatId: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';
  seatLabel: string;
}

// API が返す座席交換リクエスト
export interface ApiBuyoutRequest {
  id: string;
  status: BuyoutRequest['status'];
  seatLabel: string;
  targetBookingSeatId: string;
}

// 上映回の座席1席の状態
export interface ScreeningSeatDetail {
  id: string;
  rowLabel: string;
  seatNumber: number;
  isPremium: boolean;
  isAccessible: boolean;
  status: 'AVAILABLE' | 'HELD' | 'CONFIRMED';
  bookingSeatId: string | null;
  bookingId: string | null;
}

// 交換が承認されて仮予約に入った席
export interface ApprovedBookingSeat {
  seatLabel: string;
  unitPrice: number;
  ticketTypeName: string;
}

// 選んだ空席と券種
export interface SelectedSeat {
  seat: SeatCell;
  ticketTypeId: string;
}

// 予約・決済 API の応答
export interface BookingApiResponse {
  booking?: {
    id: string;
    bookingNumber: string;
    screening?: { startTime: string; endTime: string };
    bookingSeats?: { seat: { rowLabel: string; seatNumber: number } }[];
  };
  /** 決済後に返る入場用 QR の図形 */
  ticketQr?: TicketQrData;
  error?: string;
}

// 予約完了画面に出す内容
export interface CompletedBooking {
  bookingNumber: string;
  ticketQr: TicketQrData | null;
  /** 交換で受け取った席も含む、確定した座席 */
  seatLabels: string[];
  startTime: string;
  endTime: string;
}

// 上映開始までの残り時間の区分
export type ScreeningUrgency =
  | { kind: 'started' }
  | { kind: 'cutoff' | 'unlikely' | 'normal'; minutesUntil: number };

// 券種と席から料金を出す関数
export type SeatPricer = (ticketTypeId: string, isPremium: boolean) => number;

// シアターごとの配色
export const THEATER_THEME: Record<TheaterId, string> = {
  starry: s.themeStarry,
  abyss: s.themeAbyss,
  cyber: s.themeCyber,
};

/** API の交換リクエストを画面用の形にする */
export function normalizeBuyoutRequest(item: ApiBuyoutRequest): BuyoutRequest {
  return {
    requestId: item.id,
    seatId: item.seatLabel,
    seatLabel: item.seatLabel,
    targetBookingSeatId: item.targetBookingSeatId,
    status: item.status,
  };
}

/** 上映回の開始日時 */
export function parseScreeningStart(selection: ScreeningSelection): Date {
  const [hours, minutes = 0] = selection.time.split(':').map(Number);
  const start = new Date(`${selection.date}T00:00:00+09:00`);
  start.setHours(hours, minutes, 0, 0);
  return start;
}

/** 上映開始までの残り時間の区分 */
export function screeningUrgencyOf(selection: ScreeningSelection | null, now: number): ScreeningUrgency | null {
  if (!selection) return null;
  const minutesUntil = (parseScreeningStart(selection).getTime() - now) / 60000;
  if (minutesUntil <= 0) return { kind: 'started' };
  if (minutesUntil <= 30) return { kind: 'cutoff', minutesUntil };
  if (minutesUntil <= 60) return { kind: 'unlikely', minutesUntil };
  return { kind: 'normal', minutesUntil };
}

/** 残り時間を「X時間Y分」にする */
export function formatMinutesRemaining(minutes: number): string {
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m > 0 ? `${h}時間${m}分` : `${h}時間`;
  }
  return `${Math.max(1, Math.round(minutes))}分`;
}

// 予約ページの URL から受け取る、最初に選ぶ上映回
export interface ReserveInitialParams {
  movieId?: string;
  theater?: string;
  screen?: string;
  time?: string;
  date?: string;
  format?: string;
}
