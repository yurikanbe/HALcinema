'use server';

import { prisma } from '@/lib/prisma';
import { jstDbDate, startOfJstDay, startOfJstMonth } from '@/lib/admin/dates';
import { requireAdminAction } from '@/lib/admin/session';
import { deliverDueAnnouncements } from './news/delivery';
import { presets } from './sales/period';
import { getTotalSales } from './sales/summary';

/**
 * ダッシュボードの各領域のデータ。領域ごとに取得し、失敗した領域だけ E0006 を表示する。
 * 戻り値は画面にそのまま渡せる形（BigInt・Date は文字列）にしている。
 */

export interface KpiData {
  todayShows: number;
  todayReservations: number;
  /** 運営スタッフには表示しないため null */
  monthSales: number | null;
  monthNewMembers: number;
}

export async function loadKpis(): Promise<KpiData> {
  const user = await requireAdminAction();
  const dayStart = startOfJstDay();
  const dayEnd = startOfJstDay(new Date(), 1);
  const monthStart = startOfJstMonth();
  const monthEnd = startOfJstMonth(new Date(), 1);

  const [todayShows, todayReservations, sales, monthNewMembers] = await Promise.all([
    prisma.screening.count({ where: { startTime: { gte: dayStart, lt: dayEnd }, status: { not: 'CANCELLED' } } }),
    // 本日の上映に入っている確定済みの予約の件数
    prisma.booking.count({ where: { status: 'CONFIRMED', screening: { startTime: { gte: dayStart, lt: dayEnd } } } }),
    user.role === 'ADMIN'
      ? // 売上サマリーの「今月」（月初〜今日、上映日基準・支払い済みの確定予約）と同じ集計を使う
        getTotalSales(presets().month.from, presets().month.to)
      : Promise.resolve(null),
    prisma.user.count({ where: { role: 'MEMBER', createdAt: { gte: monthStart, lt: monthEnd } } }),
  ]);

  return { todayShows, todayReservations, monthSales: sales, monthNewMembers };
}

export interface TodayShow {
  id: string;
  startTime: string;
  movieTitle: string;
  screenName: string;
  status: string;
  reserveRate: number; // 0〜100
}

/** 本日の上映一覧（開始時刻の昇順）。予約率 = 予約済み座席数 ÷ 座席数 */
export async function loadTodayShows(): Promise<TodayShow[]> {
  await requireAdminAction();
  const rows = await prisma.screening.findMany({
    where: { startTime: { gte: startOfJstDay(), lt: startOfJstDay(new Date(), 1) } },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      startTime: true,
      status: true,
      movie: { select: { titleJa: true } },
      screen: { select: { conceptName: true, seatCount: true } },
      _count: { select: { bookingSeats: { where: { booking: { status: 'CONFIRMED' } } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id.toString(),
    startTime: r.startTime.toISOString(),
    movieTitle: r.movie.titleJa,
    screenName: r.screen.conceptName,
    status: r.status,
    reserveRate: r.screen.seatCount ? Math.round((r._count.bookingSeats / r.screen.seatCount) * 100) : 0,
  }));
}

export interface TodoData {
  unscheduledMovies: { id: string; title: string; releaseDate: string | null }[];
  pendingNews: { id: string; title: string; scheduledAt: string | null }[];
}

/** 要対応：公開日が7日以内で上映枠がない映画、配信待ち（予約配信）のお知らせ */
export async function loadTodos(): Promise<TodoData> {
  await requireAdminAction();
  // 予約配信は自動では動かない。ダッシュボードを開いたとき、時刻が来た予約配信を先に配信する
  await deliverDueAnnouncements().catch((e) => console.error('[dashboard] 予約配信の実行に失敗しました', e));
  const [movies, news] = await Promise.all([
    prisma.movie.findMany({
      where: {
        releaseDate: { gte: jstDbDate(0), lte: jstDbDate(7) },
        screenings: { none: { status: { not: 'CANCELLED' } } },
      },
      orderBy: { releaseDate: 'asc' },
      select: { id: true, titleJa: true, releaseDate: true },
    }),
    prisma.memberAnnouncement.findMany({
      where: { status: 'SCHEDULED' },
      orderBy: { scheduledAt: 'asc' },
      select: { id: true, title: true, scheduledAt: true },
    }),
  ]);
  return {
    unscheduledMovies: movies.map((m) => ({ id: m.id.toString(), title: m.titleJa, releaseDate: m.releaseDate?.toISOString() ?? null })),
    pendingNews: news.map((n) => ({ id: n.id.toString(), title: n.title, scheduledAt: n.scheduledAt?.toISOString() ?? null })),
  };
}
