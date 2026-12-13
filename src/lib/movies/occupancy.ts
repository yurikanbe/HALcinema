import { prisma } from '@/lib/prisma';
import { OCCUPANCY_DAYS } from './scheduleBuilder';

export interface Occupancy {
  /** 予約済みの席数（確定した予約） */
  reserved: number;
  /** 座席数の合計 */
  capacity: number;
}

/** 埋まり具合の割合（0〜1。座席がなければ null） */
export function occupancyRate(o: Occupancy | undefined): number | null {
  return o && o.capacity > 0 ? o.reserved / o.capacity : null;
}

/** 直近の上映（中止を除く）の埋まり具合を作品ごとに集める */
export async function recentOccupancyByMovie(now: Date = new Date(), days: number = OCCUPANCY_DAYS): Promise<Map<string, Occupancy>> {
  const rows = await prisma.screening.findMany({
    where: {
      status: { not: 'CANCELLED' },
      startTime: { gte: new Date(now.getTime() - days * 86400000), lt: now },
    },
    select: {
      movieId: true,
      screen: { select: { seatCount: true } },
      _count: { select: { bookingSeats: { where: { booking: { status: 'CONFIRMED' } } } } },
    },
  });
  const result = new Map<string, Occupancy>();
  for (const row of rows) {
    const key = row.movieId.toString();
    const current = result.get(key) ?? { reserved: 0, capacity: 0 };
    current.reserved += row._count.bookingSeats;
    current.capacity += row.screen.seatCount;
    result.set(key, current);
  }
  return result;
}
