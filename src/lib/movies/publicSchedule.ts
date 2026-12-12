import { prisma } from '@/lib/prisma';
import { THEATER_ID_BY_NAME } from '@/lib/booking/pricing';
import { FORMAT_LABEL } from '@/lib/booking/screeningService';
import { formatJstIsoDate, formatJstTime } from '@/lib/jstDate';
import { AUTO_FILL_DAYS, ensureUpcomingScreenings } from '@/lib/movies/screeningAutoFill';
import type { ScreenSchedule } from '@/types';

export interface ScheduleDay {
  /** YYYY-MM-DD（日本時間） */
  date: string;
  screens: ScreenSchedule[];
}

/** 今日から指定日数分の公開用スケジュール（これから始まる回だけ） */
export async function getPublicSchedule(days: number = AUTO_FILL_DAYS): Promise<ScheduleDay[]> {
  await ensureUpcomingScreenings(days);
  const now = new Date();
  const today = formatJstIsoDate(now);
  const dates = Array.from({ length: days }, (_, i) =>
    formatJstIsoDate(new Date(Date.parse(`${today}T00:00:00+09:00`) + i * 86400000)),
  );
  const until = new Date(Date.parse(`${dates[dates.length - 1]}T00:00:00+09:00`) + 86400000);

  const range = { gt: now, lt: until };
  const [screens, screenings, taken] = await Promise.all([
    prisma.screen.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { screenNumber: 'asc' },
      select: { id: true, screenNumber: true, seatCount: true, theater: { select: { name: true } } },
    }),
    prisma.screening.findMany({
      where: { status: 'SCHEDULED', movie: { isActive: true }, startTime: range },
      orderBy: { startTime: 'asc' },
      select: {
        id: true,
        screenId: true,
        startTime: true,
        format: true,
        movie: { select: { slug: true, titleJa: true, durationMinutes: true } },
      },
    }),
    // 埋まっている席（確定済みと、期限内の仮押さえ）を回ごとに数える
    prisma.screeningSeatLock.groupBy({
      by: ['screeningId'],
      where: {
        screening: { status: 'SCHEDULED', startTime: range },
        OR: [{ status: 'CONFIRMED' }, { expiresAt: { gt: now } }],
      },
      _count: { _all: true },
    }),
  ]);
  const takenById = new Map(taken.map((t) => [t.screeningId.toString(), t._count._all]));

  return dates.map((date) => ({
    date,
    screens: screens.flatMap((screen) => {
      const theaterId = THEATER_ID_BY_NAME[screen.theater?.name ?? ''];
      if (!theaterId) return [];
      const shows = screenings
        .filter((s) => s.screenId === screen.id && formatJstIsoDate(s.startTime) === date)
        .map((s) => {
          const seats = Math.max(0, screen.seatCount - (takenById.get(s.id.toString()) ?? 0));
          return {
            movieId: s.movie.slug,
            title: s.movie.titleJa,
            start: formatJstTime(s.startTime),
            duration: s.movie.durationMinutes,
            format: FORMAT_LABEL[s.format],
            seats,
            taken: seats === 0,
          };
        });
      return [{ theaterId, screen: `Screen ${screen.screenNumber}`, shows }];
    }),
  }));
}

/** 公開用スケジュール。DB に届かないときは空にする（作品ページを表示できるように） */
export async function getPublicScheduleOrEmpty(days?: number): Promise<ScheduleDay[]> {
  try {
    return await getPublicSchedule(days);
  } catch (e) {
    console.error('[schedule] 上映スケジュールを読めませんでした', e);
    return [];
  }
}
