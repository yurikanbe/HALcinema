import type { AccountStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { periodRange, type Period } from '../sales/period';
import { BOOKING_STATUS_LABEL, getMemberSeatMoves, seatLabel } from '../reservations/queries';

export const MEMBER_PAGE_SIZE = 20;

export const MEMBER_STATUS_LABEL: Record<AccountStatus, string> = { ACTIVE: '利用中', SUSPENDED: '停止中' };

export interface MemberSearch {
  keyword: string;
  status: '' | AccountStatus;
  period: Period;
  page: number;
}

/** URL の検索条件を読み取る */
export function parseMemberSearch(raw: Record<string, string | string[] | undefined>, period: Period): MemberSearch {
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const page = Number(one('page'));
  const status = one('status');
  return {
    keyword: one('q').trim().slice(0, 255),
    status: status === 'ACTIVE' || status === 'SUSPENDED' ? status : '',
    period,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** 検索条件を URL のクエリ文字列にする */
export function memberQuery(s: MemberSearch, page = s.page): string {
  const q = new URLSearchParams();
  if (s.keyword) q.set('q', s.keyword);
  if (s.status) q.set('status', s.status);
  if (s.period.from) q.set('from', s.period.from);
  if (s.period.to) q.set('to', s.period.to);
  if (page > 1) q.set('page', String(page));
  const text = q.toString();
  return text ? `?${text}` : '';
}

export interface MemberRow {
  id: string;
  memberId: string;
  name: string;
  email: string;
  createdAt: Date;
  bookingCount: number;
  favoriteCount: number;
  status: AccountStatus;
}

/** 会員（users.role = MEMBER）の検索。登録日の新しい順。予約件数は、会員詳細の予約履歴に出る件数と同じ */
export async function searchMembers(s: MemberSearch): Promise<{ items: MemberRow[]; total: number; page: number; totalPages: number }> {
  const range = periodRange(s.period);
  const where: Prisma.UserWhereInput = {
    role: 'MEMBER',
    ...(s.status ? { status: s.status } : {}),
    ...(range && (range.gte || range.lt) ? { createdAt: range } : {}),
    ...(s.keyword
      ? {
          OR: [
            { name: { contains: s.keyword, mode: 'insensitive' } },
            { email: { contains: s.keyword, mode: 'insensitive' } },
            { memberId: { contains: s.keyword, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  /** 指定ページの一覧を取得する */
  const findPage = (p: number) =>
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (p - 1) * MEMBER_PAGE_SIZE,
      take: MEMBER_PAGE_SIZE,
      select: {
        id: true,
        memberId: true,
        name: true,
        email: true,
        createdAt: true,
        status: true,
        _count: { select: { bookings: true, userFavorites: true } },
      },
    });
  // 件数と一覧を並行して取得
  const [total, firstRows] = await Promise.all([prisma.user.count({ where }), findPage(s.page)]);
  const totalPages = Math.max(1, Math.ceil(total / MEMBER_PAGE_SIZE));
  const page = Math.min(s.page, totalPages);
  const rows = page === s.page ? firstRows : await findPage(page);
  return {
    total,
    page,
    totalPages,
    items: rows.map((u) => ({
      id: u.id,
      memberId: u.memberId,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      bookingCount: u._count.bookings,
      favoriteCount: u._count.userFavorites,
      status: u.status,
    })),
  };
}

/** 会員詳細：基本情報・推し登録・予約履歴・座席交換履歴。会員でなければ null */
export async function getMemberDetail(id: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  // 座席交換履歴を並行して取得
  const [member, seatMoves] = await Promise.all([
    prisma.user.findFirst({
      where: { id, role: 'MEMBER' },
      select: {
        id: true,
        memberId: true,
        name: true,
        email: true,
        createdAt: true,
        lastLoginAt: true,
        status: true,
        suspendedReason: true,
        suspendedAt: true,
        userFavorites: { orderBy: { createdAt: 'asc' }, select: { creator: { select: { id: true, name: true } } } },
        bookings: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            bookingNumber: true,
            createdAt: true,
            totalAmount: true,
            status: true,
            screening: { select: { startTime: true, movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } } },
            bookingSeats: { orderBy: { id: 'asc' }, select: { seat: { select: { rowLabel: true, seatNumber: true } } } },
          },
        },
      },
    }),
    getMemberSeatMoves(id),
  ]);
  if (!member) return null;
  return {
    member,
    favorites: member.userFavorites.map((f) => ({ id: f.creator.id.toString(), name: f.creator.name })),
    bookings: member.bookings.map((b) => ({
      id: b.id.toString(),
      bookingNumber: b.bookingNumber,
      createdAt: b.createdAt,
      movieTitle: b.screening.movie.titleJa,
      startTime: b.screening.startTime,
      screenName: b.screening.screen.conceptName,
      seats: b.bookingSeats.map((s) => seatLabel(s.seat)).join('、'),
      totalAmount: b.totalAmount,
      statusLabel: BOOKING_STATUS_LABEL[b.status],
      status: b.status,
    })),
    seatMoves,
  };
}
