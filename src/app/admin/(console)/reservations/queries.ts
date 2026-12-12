import type { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { parsePeriod, periodRange, type Period } from '../sales/period';

export const RESERVATION_PAGE_SIZE = 20;

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  CONFIRMED: '予約済み',
  CANCELLED: 'キャンセル',
  EXPIRED: '期限切れ',
  PENDING: '支払い待ち',
};

export const BOOKING_STATUS_BADGE: Record<BookingStatus, string> = {
  CONFIRMED: 'adm-badge--blue',
  CANCELLED: 'adm-badge--red',
  EXPIRED: 'adm-badge--gray',
  PENDING: 'adm-badge--orange',
};

export const PAYMENT_METHOD: Record<string, string> = { CREDIT_CARD: 'クレジットカード', QR: 'QR決済' };
export const PAYMENT_STATUS: Record<string, string> = { UNPAID: '未払い', PROCESSING: '処理中', COMPLETED: '支払い済み', FAILED: '失敗', REFUNDED: '返金済み' };

/** 座席の表示名（A1 など） */
export const seatLabel = (s: { rowLabel: string; seatNumber: number }) => `${s.rowLabel}${s.seatNumber}`;

export interface ReservationSearch {
  keyword: string;
  period: Period;
  movieId: string;
  status: '' | BookingStatus;
  page: number;
}

/** URL の検索条件を読み取る */
export function parseReservationSearch(raw: Record<string, string | string[] | undefined>, period: Period): ReservationSearch {
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const page = Number(one('page'));
  const status = one('status');
  return {
    keyword: one('q').trim().slice(0, 255),
    period,
    movieId: /^\d+$/.test(one('movieId')) ? one('movieId') : '',
    status: status in BOOKING_STATUS_LABEL ? (status as BookingStatus) : '',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** 検索条件を URL のクエリ文字列にする（ページ移動・詳細パネルのリンクで条件を保つ） */
export function reservationQuery(s: ReservationSearch, extra: { page?: number; detail?: string } = {}): string {
  const q = new URLSearchParams();
  if (s.keyword) q.set('q', s.keyword);
  if (s.period.from) q.set('from', s.period.from);
  if (s.period.to) q.set('to', s.period.to);
  if (s.movieId) q.set('movieId', s.movieId);
  if (s.status) q.set('status', s.status);
  const page = extra.page ?? s.page;
  if (page > 1) q.set('page', String(page));
  if (extra.detail) q.set('detail', extra.detail);
  const text = q.toString();
  return text ? `?${text}` : '';
}

/** 会員詳細から予約一覧へ戻るリンク（URL の値は検索条件として読み直す） */
export function reservationBackHref(back: unknown): string {
  const raw = Object.fromEntries(new URLSearchParams(typeof back === 'string' ? back : ''));
  const search = parseReservationSearch(raw, parsePeriod(raw.from, raw.to));
  const detail = /^\d+$/.test(raw.detail ?? '') ? raw.detail : undefined;
  return adminRoutes.reservations() + reservationQuery(search, { detail });
}

export interface ReservationRow {
  id: string;
  bookingNumber: string;
  createdAt: Date;
  /** 会員なら会員ID（会員詳細へのリンク用）。ゲスト予約は null */
  userId: string | null;
  memberName: string;
  movieTitle: string;
  startTime: Date;
  screenName: string;
  seats: string;
  totalAmount: number;
  status: BookingStatus;
  hasSeatMove: boolean;
}

/** 検索条件を予約の絞り込みにする */
function reservationWhere(s: ReservationSearch): Prisma.BookingWhereInput {
  const range = periodRange(s.period);
  return {
    ...(s.status ? { status: s.status } : {}),
    ...(s.movieId || (range && (range.gte || range.lt))
      ? { screening: { ...(s.movieId ? { movieId: BigInt(s.movieId) } : {}), ...(range ? { startTime: range } : {}) } }
      : {}),
    ...(s.keyword
      ? {
          // 予約番号・会員名・メールの部分一致（ゲスト予約はゲストの名前・メールも対象）
          OR: [
            { bookingNumber: { contains: s.keyword, mode: 'insensitive' } },
            { user: { name: { contains: s.keyword, mode: 'insensitive' } } },
            { user: { email: { contains: s.keyword, mode: 'insensitive' } } },
            { guestName: { contains: s.keyword, mode: 'insensitive' } },
            { guestEmail: { contains: s.keyword, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

/** 予約を検索する（件数とページつき） */
export async function searchReservations(s: ReservationSearch): Promise<{ items: ReservationRow[]; total: number; page: number; totalPages: number }> {
  const where = reservationWhere(s);

  /** 指定ページの一覧を取得する */
  const findPage = (p: number) =>
    prisma.booking.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (p - 1) * RESERVATION_PAGE_SIZE,
      take: RESERVATION_PAGE_SIZE,
      select: {
        id: true,
        bookingNumber: true,
        createdAt: true,
        userId: true,
        guestName: true,
        totalAmount: true,
        status: true,
        user: { select: { name: true } },
        screening: { select: { startTime: true, movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } } },
        bookingSeats: { select: { seat: { select: { rowLabel: true, seatNumber: true } } }, orderBy: { id: 'asc' } },
        requestedSeatMoves: { where: { status: 'APPROVED' }, select: { id: true }, take: 1 },
        targetedSeatMoves: { where: { status: 'APPROVED' }, select: { id: true }, take: 1 },
      },
    });
  // 件数と一覧を並行して取得
  const [total, firstRows] = await Promise.all([prisma.booking.count({ where }), findPage(s.page)]);
  const totalPages = Math.max(1, Math.ceil(total / RESERVATION_PAGE_SIZE));
  const page = Math.min(s.page, totalPages);
  const rows = page === s.page ? firstRows : await findPage(page);

  return {
    total,
    page,
    totalPages,
    items: rows.map((r) => ({
      id: r.id.toString(),
      bookingNumber: r.bookingNumber,
      createdAt: r.createdAt,
      userId: r.userId,
      memberName: r.user?.name ?? `${r.guestName ?? '—'}（ゲスト）`,
      movieTitle: r.screening.movie.titleJa,
      startTime: r.screening.startTime,
      screenName: r.screening.screen.conceptName,
      seats: r.bookingSeats.map((b) => seatLabel(b.seat)).join('、'),
      totalAmount: r.totalAmount,
      status: r.status,
      hasSeatMove: r.requestedSeatMoves.length + r.targetedSeatMoves.length > 0,
    })),
  };
}

/** CSV に出せる件数の上限（重くならないようにする） */
export const RESERVATION_CSV_LIMIT = 10000;

/** CSV 出力用に、検索条件に合う予約をすべて（上限まで）取得する */
export async function listReservationsForCsv(s: ReservationSearch) {
  return prisma.booking.findMany({
    where: reservationWhere(s),
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: RESERVATION_CSV_LIMIT,
    select: {
      bookingNumber: true,
      createdAt: true,
      guestName: true,
      guestEmail: true,
      guestPhone: true,
      totalAmount: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      checkedInAt: true,
      cancelledAt: true,
      user: { select: { memberId: true, name: true, email: true } },
      screening: { select: { startTime: true, movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } } },
      bookingSeats: {
        orderBy: { id: 'asc' },
        select: { unitPrice: true, seat: { select: { rowLabel: true, seatNumber: true } }, ticketType: { select: { nameJa: true } } },
      },
    },
  });
}

export interface SeatMoveRow {
  id: string;
  at: Date;
  /** この予約（会員）から見た役割 */
  role: '申請側' | '受けた側';
  before: string;
  after: string;
  /** 申請側は追加料金、受けた側はキャッシュバック */
  amountLabel: string;
  amount: number;
}

const moveSelect = {
  id: true,
  requesterUserId: true,
  requesterBookingId: true,
  fee: true,
  cashbackAmount: true,
  requestedAt: true,
  respondedAt: true,
  requesterBookingSeat: { select: { seat: { select: { rowLabel: true, seatNumber: true } } } },
  targetBookingSeat: { select: { seat: { select: { rowLabel: true, seatNumber: true } } } },
} satisfies Prisma.SeatMoveRequestSelect;

type MoveRecord = Prisma.SeatMoveRequestGetPayload<{ select: typeof moveSelect }>;

/** 座席交換の記録を、申請側／受けた側の立場で見た表示にする */
function toSeatMoveRow(m: MoveRecord, asRequester: boolean): SeatMoveRow {
  const mine = asRequester ? m.requesterBookingSeat : m.targetBookingSeat;
  const other = asRequester ? m.targetBookingSeat : m.requesterBookingSeat;
  return {
    id: m.id.toString(),
    at: m.respondedAt ?? m.requestedAt,
    role: asRequester ? '申請側' : '受けた側',
    before: mine ? seatLabel(mine.seat) : '—',
    after: other ? seatLabel(other.seat) : '—',
    amountLabel: asRequester ? '追加料金' : 'キャッシュバック',
    amount: asRequester ? m.fee : m.cashbackAmount,
  };
}

/** 会員の座席交換履歴（成立したもの。新しい順） */
export async function getMemberSeatMoves(userId: string): Promise<SeatMoveRow[]> {
  const rows = await prisma.seatMoveRequest.findMany({
    where: { status: 'APPROVED', OR: [{ requesterUserId: userId }, { targetBooking: { userId } }] },
    orderBy: [{ respondedAt: 'desc' }, { id: 'desc' }],
    select: moveSelect,
  });
  return rows.map((m) => toSeatMoveRow(m, m.requesterUserId === userId));
}

/** 予約の詳細を取得する */
export async function getReservationDetail(idText: string) {
  if (!/^\d+$/.test(idText)) return null;
  const id = BigInt(idText);
  // 座席交換履歴を並行して取得
  const [booking, moves] = await Promise.all([
    prisma.booking.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, memberId: true, name: true, email: true } },
        parentBooking: { select: { bookingNumber: true } },
        screening: { include: { movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } } },
        bookingSeats: { orderBy: { id: 'asc' }, include: { seat: true, ticketType: { select: { nameJa: true } } } },
      },
    }),
    prisma.seatMoveRequest.findMany({
      where: { status: 'APPROVED', OR: [{ requesterBookingId: id }, { targetBookingId: id }] },
      orderBy: [{ respondedAt: 'desc' }, { id: 'desc' }],
      select: moveSelect,
    }),
  ]);
  if (!booking) return null;
  return { booking, seatMoves: moves.map((m) => toSeatMoveRow(m, m.requesterBookingId === id)) };
}
