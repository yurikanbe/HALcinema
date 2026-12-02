import { prisma } from '@/lib/prisma';
import { toDateInputValue } from '@/lib/admin/dates';
import { addDays, jstDateTime } from './time';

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

/**
 * 週・スクリーンごとの上映枠（月曜 9:00 〜 翌週月曜 9:00）。
 * 予約済み座席数は有効な予約（CONFIRMED）の座席数。予約率＝予約済み座席数÷座席数。
 */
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
