import { prisma } from '@/lib/prisma';
import { addDays, jstDateString, mondayOf, shortDate } from '../schedules/time';
import { daysBetween } from './period';

/**
 * 売上サマリーの集計。
 *  - 対象：予約が確定（CONFIRMED）かつ支払い済み（COMPLETED）。キャンセル・返金済みは除く
 *  - 期間は上映日基準（予約一覧へ渡す期間が上映日の絞り込みなので揃える）
 *  - 予約件数は予約単位。2本目割引・ゲスト予約は含める。館内フード注文は含めない
 *  - 座席交換は APPROVED の fee・cashback_amount（予約ごとに記録された値。料金設定の値ではない）
 *  - 差引＝追加料金合計−キャッシュバック合計
 */
export interface SalesSummary {
  kpi: { totalSales: number; bookingCount: number; seatMoveFee: number; seatMoveCashback: number; net: number };
  /** 日別（31日を超える期間は週単位） */
  daily: { label: string; value: number }[];
  weekly: boolean;
  /** 作品別。売上の多い順（全作品） */
  byMovie: { movieId: string; title: string; count: number; sales: number }[];
  byScreenType: { type: 'Starry' | 'Abyss' | 'Cyber'; count: number; sales: number; share: number }[];
  hasData: boolean;
}

const SCREEN_TYPES = ['Starry', 'Abyss', 'Cyber'] as const;

/** 期間（上映日）の総売上だけを返す。ダッシュボードの「今月の売上」で使い、売上サマリーの総売上と同じルールで数える */
export async function getTotalSales(from: string, to: string): Promise<number> {
  const sum = await prisma.booking.aggregate({
    _sum: { totalAmount: true },
    where: {
      status: 'CONFIRMED',
      paymentStatus: 'COMPLETED',
      screening: { startTime: { gte: new Date(`${from}T00:00:00+09:00`), lt: new Date(`${addDays(to, 1)}T00:00:00+09:00`) } },
    },
  });
  return sum._sum.totalAmount ?? 0;
}

export async function getSalesSummary(from: string, to: string): Promise<SalesSummary> {
  const range = { gte: new Date(`${from}T00:00:00+09:00`), lt: new Date(`${addDays(to, 1)}T00:00:00+09:00`) };

  const [bookings, moves] = await Promise.all([
    prisma.booking.findMany({
      where: { status: 'CONFIRMED', paymentStatus: 'COMPLETED', screening: { startTime: range } },
      select: {
        totalAmount: true,
        screening: { select: { startTime: true, movieId: true, movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } } },
      },
    }),
    prisma.seatMoveRequest.aggregate({
      _sum: { fee: true, cashbackAmount: true },
      where: { status: 'APPROVED', screening: { startTime: range } },
    }),
  ]);

  const totalSales = bookings.reduce((s, b) => s + b.totalAmount, 0);
  const seatMoveFee = moves._sum.fee ?? 0;
  const seatMoveCashback = moves._sum.cashbackAmount ?? 0;

  // 日別（期間が31日を超えるときは、月曜始まりの週単位にまとめる）
  const weekly = daysBetween(from, to) > 31;
  const bucketOf = (date: string) => (weekly ? mondayOf(date) : date);
  const buckets = new Map<string, number>();
  for (let d = from; d <= to; d = addDays(d, 1)) buckets.set(bucketOf(d), 0);
  for (const b of bookings) {
    const key = bucketOf(jstDateString(b.screening.startTime));
    buckets.set(key, (buckets.get(key) ?? 0) + b.totalAmount);
  }
  const daily = [...buckets.entries()].map(([key, value]) => ({ label: weekly ? `${shortDate(key)}〜` : shortDate(key), value }));

  const movies = new Map<string, { movieId: string; title: string; count: number; sales: number }>();
  const types = new Map<string, { count: number; sales: number }>(SCREEN_TYPES.map((t) => [t, { count: 0, sales: 0 }]));
  for (const b of bookings) {
    const id = b.screening.movieId.toString();
    const m = movies.get(id) ?? { movieId: id, title: b.screening.movie.titleJa, count: 0, sales: 0 };
    m.count += 1;
    m.sales += b.totalAmount;
    movies.set(id, m);
    const t = types.get(b.screening.screen.conceptName.split(' ')[0]);
    if (t) {
      t.count += 1;
      t.sales += b.totalAmount;
    }
  }

  return {
    kpi: { totalSales, bookingCount: bookings.length, seatMoveFee, seatMoveCashback, net: seatMoveFee - seatMoveCashback },
    daily,
    weekly,
    byMovie: [...movies.values()].sort((a, b) => b.sales - a.sales || a.title.localeCompare(b.title, 'ja')),
    byScreenType: SCREEN_TYPES.map((type) => {
      const t = types.get(type)!;
      return { type, ...t, share: totalSales > 0 ? Math.round((t.sales / totalSales) * 1000) / 10 : 0 };
    }),
    hasData: bookings.length > 0,
  };
}
