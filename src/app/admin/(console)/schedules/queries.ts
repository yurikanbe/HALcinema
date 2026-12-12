import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { toDateInputValue } from '@/lib/admin/dates';
import { addDays, jstDateTime } from './time';
import { occupancyRate, recentOccupancyByMovie } from '@/lib/movies/occupancy';
import { demandFactors } from '@/lib/movies/scheduleBuilder';

/** まだ有効な座席の確保（確定済み、または期限内の仮押さえ） */
export function activeLockWhere(now: Date): Prisma.ScreeningSeatLockWhereInput {
  return { OR: [{ status: 'CONFIRMED' }, { status: 'HELD', OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }] };
}

/** 上映を動かせなくする予約の数え方（確定した予約の席と、有効な座席の確保） */
export function lockingCounts(now: Date) {
  return {
    bookingSeats: { where: { booking: { status: 'CONFIRMED' as const } } },
    screeningSeatLocks: { where: activeLockWhere(now) },
  };
}

export interface ScreenOption {
  id: string;
  name: string;
  seatCount: number;
  status: 'ACTIVE' | 'SUSPENDED';
}

/** 全スクリーン（Starry 1〜3、Abyss 1〜2、Cyber 1〜3 の順） */
export async function listScreens(): Promise<ScreenOption[]> {
  const rows = await prisma.screen.findMany({
    orderBy: { screenNumber: 'asc' },
    select: { id: true, conceptName: true, seatCount: true, status: true },
  });
  return rows.map((s) => ({ id: s.id.toString(), name: s.conceptName, seatCount: s.seatCount, status: s.status }));
}

export interface MovieOption {
  id: string;
  title: string;
  durationMinutes: number;
  posterUrl: string | null;
  /** 公開日 'yyyy-mm-dd'。なければ '' */
  releaseDate: string;
}

/** 映画の選択肢（登録済みの映画すべて） */
export async function listMoviesForSelect(): Promise<MovieOption[]> {
  const rows = await prisma.movie.findMany({
    orderBy: { titleJa: 'asc' },
    select: { id: true, titleJa: true, durationMinutes: true, posterImageUrl: true, releaseDate: true },
  });
  return rows.map((m) => ({
    id: m.id.toString(),
    title: m.titleJa,
    durationMinutes: m.durationMinutes,
    posterUrl: m.posterImageUrl,
    releaseDate: toDateInputValue(m.releaseDate),
  }));
}

export interface WeekSlot {
  id: string;
  movieId: string;
  movieTitle: string;
  startTime: Date;
  endTime: Date;
  status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED';
  /** 週の何日目か（0=月曜 … 6=日曜）。営業日（9:00 始まり）で数える */
  dayIndex: number;
  /** 営業日の 9:00 から開始までの分 */
  startMinutes: number;
  durationMinutes: number;
  reservedSeats: number;
  capacity: number;
}

/** 週・スクリーンごとの上映枠と予約率 */
export async function getWeekSchedule(screenId: bigint, monday: string): Promise<WeekSlot[]> {
  const weekStart = jstDateTime(monday, '09:00');
  const weekEnd = jstDateTime(addDays(monday, 7), '09:00');
  const rows = await prisma.screening.findMany({
    where: { screenId, startTime: { gte: weekStart, lt: weekEnd } },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      movieId: true,
      startTime: true,
      endTime: true,
      status: true,
      movie: { select: { titleJa: true } },
      screen: { select: { seatCount: true } },
      _count: { select: { bookingSeats: { where: { booking: { status: 'CONFIRMED' } } } } },
    },
  });
  const DAY = 24 * 60 * 60 * 1000;
  return rows.map((r) => {
    const offset = r.startTime.getTime() - weekStart.getTime();
    return {
      id: r.id.toString(),
      movieId: r.movieId.toString(),
      movieTitle: r.movie.titleJa,
      startTime: r.startTime,
      endTime: r.endTime,
      status: r.status,
      dayIndex: Math.floor(offset / DAY),
      startMinutes: Math.round((offset % DAY) / 60000),
      durationMinutes: Math.round((r.endTime.getTime() - r.startTime.getTime()) / 60000),
      reservedSeats: r._count.bookingSeats,
      capacity: r.screen.seatCount,
    };
  });
}

export interface BoardScreening {
  id: string;
  movieId: string;
  title: string;
  screenId: string;
  /** 営業日の 0:00 からの開始（分） */
  start: number;
  duration: number;
  reservedSeats: number;
  capacity: number;
  /** 予約・仮押さえがあり動かせない */
  locked: boolean;
}

export interface BoardMovie {
  id: string;
  title: string;
  duration: number;
  /** 直近の埋まり具合（0〜1。実績がなければ null） */
  recentRate: number | null;
  /** 自動編成で使う上映の多さの倍率 */
  demand: number;
}

/** 並べ替えモード：シアターのスクリーン、その日の上映、その日に組める映画 */
export async function getBoardData(theaterName: string, theaterType: string, date: string) {
  const dayStart = jstDateTime(date, '00:00');
  const [screens, screenings, movies, occupancy] = await Promise.all([
    prisma.screen.findMany({
      where: { status: 'ACTIVE', theater: { name: theaterName } },
      orderBy: { screenNumber: 'asc' },
      select: { id: true, conceptName: true, seatCount: true },
    }),
    prisma.screening.findMany({
      where: {
        status: 'SCHEDULED',
        screen: { status: 'ACTIVE', theater: { name: theaterName } },
        startTime: { gte: jstDateTime(date, '09:00'), lt: jstDateTime(addDays(date, 1), '09:00') },
      },
      orderBy: { startTime: 'asc' },
      select: {
        id: true,
        movieId: true,
        screenId: true,
        startTime: true,
        endTime: true,
        movie: { select: { titleJa: true } },
        screen: { select: { seatCount: true } },
        _count: { select: lockingCounts(new Date()) },
      },
    }),
    prisma.movie.findMany({
      where: {
        isActive: true,
        theaterTypes: { has: theaterType },
        releaseDate: { lte: new Date(`${date}T00:00:00Z`) },
        OR: [{ screeningEndDate: null }, { screeningEndDate: { gte: new Date(`${date}T00:00:00Z`) } }],
      },
      orderBy: { releaseDate: 'desc' },
      select: { id: true, titleJa: true, durationMinutes: true },
    }),
    recentOccupancyByMovie(),
  ]);
  const demand = demandFactors(occupancy);

  return {
    screens: screens.map((s) => ({ id: s.id.toString(), name: s.conceptName, seatCount: s.seatCount })),
    screenings: screenings.map(
      (r): BoardScreening => ({
        id: r.id.toString(),
        movieId: r.movieId.toString(),
        title: r.movie.titleJa,
        screenId: r.screenId.toString(),
        start: Math.round((r.startTime.getTime() - dayStart.getTime()) / 60000),
        duration: Math.round((r.endTime.getTime() - r.startTime.getTime()) / 60000),
        reservedSeats: r._count.bookingSeats,
        capacity: r.screen.seatCount,
        locked: r._count.bookingSeats > 0 || r._count.screeningSeatLocks > 0,
      }),
    ),
    movies: movies.map(
      (m): BoardMovie => ({
        id: m.id.toString(),
        title: m.titleJa,
        duration: m.durationMinutes,
        recentRate: occupancyRate(occupancy.get(m.id.toString())),
        demand: demand.get(m.id.toString()) ?? 1,
      }),
    ),
  };
}
