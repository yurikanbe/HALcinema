import type { TheaterId } from '@/lib/site/theaterConfig';

/** database-data-items: ticket_types */
export interface TicketType {
  id: string;
  dbId?: string;
  nameJa: string;
  basePrice: number;
}

export const TICKET_TYPES: TicketType[] = [
  { id: 'general', nameJa: '一般', basePrice: 1800 },
  { id: 'university', nameJa: '大学生等', basePrice: 1600 },
  { id: 'student', nameJa: '中学・高校生', basePrice: 1400 },
  { id: 'child', nameJa: '小学生・幼児', basePrice: 1000 },
];

export const PREMIUM_SURCHARGE = 500;
// 座席交換リクエストの手数料（料金設定を読めないときの値）
export const DEFAULT_SEAT_MOVE_FEE = 100;
export const MAX_SEATS_PER_BOOKING = 6;

export interface SeatCell {
  id: string;
  dbId?: string;
  row: string;
  number: number;
  isPremium: boolean;
  isAccessible: boolean;
  status?: 'AVAILABLE' | 'HELD' | 'CONFIRMED';
}

export interface ScreeningSelection {
  screeningId?: string;
  movieId: string;
  movieTitle: string;
  poster?: string;
  duration: number;
  theaterId: TheaterId;
  theaterName: string;
  screen: string;
  screenNumber: number;
  conceptName: string;
  time: string;
  format: string;
  date: string;
  dateLabel: string;
  remainingSeats?: number;
  seats?: SeatCell[];
  ticketTypes?: TicketType[];
}

export interface ReserveShowOption extends ScreeningSelection {
  screeningKey: string;
  seatMoveFee?: number;
  /** ログイン中の会員が空き待ち中か */
  waitlisted?: boolean;
}

/** 日付を「YYYY年M月D日（曜）」にする */
function formatDateLabel(date: Date): string {
  const days = ['日', '月', '火', '水', '木', '金', '土'];
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${days[date.getDay()]}）`;
}

/** 日付を YYYY-MM-DD にする */
function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface ReserveDateOption {
  date: string;
  label: string;
}

// 公開スケジュール・自動編成（AUTO_FILL_DAYS）と同じ日数
const RESERVABLE_DAY_COUNT = 7;

/** 予約できる日付の一覧 */
export function listReservableDates(from = new Date()): ReserveDateOption[] {
  const options: ReserveDateOption[] = [];
  for (let i = 0; i < RESERVABLE_DAY_COUNT; i += 1) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    options.push({ date: toISODate(date), label: formatDateLabel(date) });
  }
  return options;
}

/** 固定の券種で座席1席の料金を計算する */
export function calcSeatPrice(ticketTypeId: string, isPremium: boolean): number {
  const ticket = TICKET_TYPES.find((t) => t.id === ticketTypeId) ?? TICKET_TYPES[0];
  return ticket.basePrice + (isPremium ? PREMIUM_SURCHARGE : 0);
}

/** 金額を「¥1,800」にする */
export function formatYen(amount: number): string {
  return `¥${amount.toLocaleString('ja-JP')}`;
}

/** 上映回の予約ページの URL を作る */
export function buildReserveUrl(selection: Pick<ScreeningSelection, 'movieId' | 'theaterId' | 'screen' | 'time' | 'date' | 'format'>): string {
  const q = new URLSearchParams({
    movieId: selection.movieId,
    theater: selection.theaterId,
    screen: selection.screen,
    time: selection.time,
    date: selection.date,
    format: selection.format,
  });
  return `/reserve?${q.toString()}`;
}
