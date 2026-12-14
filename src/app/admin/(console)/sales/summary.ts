import { prisma } from '@/lib/prisma';
import { addDays, jstDateString, mondayOf, shortDate } from '../schedules/time';
import { daysBetween } from './period';

/** 売上サマリーの集計（確定・支払い済みの予約が対象。期間は上映日基準） */
export interface SalesSummary {
  kpi: { totalSales: number; bookingCount: number; seatMoveFee: number; seatMoveCashback: number; net: number };
  /** 日別（31日を超える期間は週単位） */
  daily: { label: string; value: number }[];
  weekly: boolean;
  /** 作品別。売上の多い順（全作品） */
  byMovie: { movieId: string; title: string; count: number; sales: number }[];
  byScreenType: { type: 'Starry' | 'Abyss' | 'Cyber'; count: number; sales: number; share: number }[];
  hasData: boolean;
  /** 館内フード（取り消し以外の注文。期間は注文日基準） */
  food: FoodSales;
}

/** 館内フードの売上 */
export interface FoodSales {
  totalSales: number;
  orderCount: number;
  /** 種類別。売上の多い順 */
  byCategory: { category: string; quantity: number; sales: number }[];
  /** 商品別。売上の多い順（全商品） */
  byProduct: { productId: string; name: string; category: string; quantity: number; sales: number }[];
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

/** 期間の売上を集計する */
export async function getSalesSummary(from: string, to: string): Promise<SalesSummary> {
  const range = { gte: new Date(`${from}T00:00:00+09:00`), lt: new Date(`${addDays(to, 1)}T00:00:00+09:00`) };

  const [bookings, moves, food] = await Promise.all([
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
    getFoodSales(range),
  ]);

  const totalSales = bookings.reduce((s, b) => s + b.totalAmount, 0);
  const seatMoveFee = moves._sum.fee ?? 0;
  const seatMoveCashback = moves._sum.cashbackAmount ?? 0;

  // 日別（期間が31日を超えるときは、月曜始まりの週単位にまとめる）
  const weekly = daysBetween(from, to) > 31;
  /** 日付をグラフの区切り（日または週）にする */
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
    food,
  };
}

/** 期間（注文日）の館内フードの売上を集計する */
async function getFoodSales(range: { gte: Date; lt: Date }): Promise<FoodSales> {
  const items = await prisma.concessionOrderItem.findMany({
    where: { order: { status: { not: 'CANCELLED' }, createdAt: range } },
    select: { orderId: true, productId: true, quantity: true, unitPrice: true, product: { select: { nameJa: true, category: true } } },
  });

  const products = new Map<string, FoodSales['byProduct'][number]>();
  const categories = new Map<string, FoodSales['byCategory'][number]>();
  for (const item of items) {
    const sales = item.unitPrice * item.quantity;
    const id = item.productId.toString();
    const p = products.get(id) ?? { productId: id, name: item.product.nameJa, category: item.product.category, quantity: 0, sales: 0 };
    p.quantity += item.quantity;
    p.sales += sales;
    products.set(id, p);
    const c = categories.get(item.product.category) ?? { category: item.product.category, quantity: 0, sales: 0 };
    c.quantity += item.quantity;
    c.sales += sales;
    categories.set(c.category, c);
  }

  /** 売上の多い順（同じなら名前順）に並べる */
  const bySales = <T extends { sales: number }>(list: T[], name: (x: T) => string) =>
    list.sort((a, b) => b.sales - a.sales || name(a).localeCompare(name(b), 'ja'));

  return {
    totalSales: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    orderCount: new Set(items.map((item) => item.orderId.toString())).size,
    byCategory: bySales([...categories.values()], (c) => c.category),
    byProduct: bySales([...products.values()], (p) => p.name),
  };
}
