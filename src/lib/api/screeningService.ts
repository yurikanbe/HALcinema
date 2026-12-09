import { ScreeningFormat } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ensureUpcomingScreenings } from '@/lib/screeningAutoFill';

import type { TheaterId } from '@/lib/theaterConfig';

// 劇場名から劇場 ID への対応
const THEATER_ID_BY_NAME: Record<string, TheaterId> = {
  'Starry Theater': 'starry',
  'Abyss Theater': 'abyss',
  'Cyber Theater': 'cyber',
};

// 上映形式の表示名
const FORMAT_LABEL: Record<ScreeningFormat, string> = {
  SUBTITLED: '字幕',
  DUBBED: '吹替',
  ORIGINAL: 'オリジナル',
};

/** 日本時間の HH:mm にする */
function formatTime(date: Date): string {
  return new Intl.DateTimeFormat('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Tokyo',
  }).format(date);
}

/** 日本時間の YYYY-MM-DD にする */
function formatIsoDate(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Tokyo',
  }).format(date);
}

/** 日本時間の「YYYY年M月D日（曜）」にする */
function formatDateLabel(date: Date): string {
  const parts = new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'Asia/Tokyo',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  const weekday = parts.find((part) => part.type === 'weekday')?.value;
  return `${year}年${month}月${day}日（${weekday}）`;
}

/** 日本時間の1日分の範囲（UTC）を返す。形式が不正なら null */
export function jstDateRange(isoDate: string): { gte: Date; lt: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const start = new Date(`${isoDate}T00:00:00+09:00`);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { gte: start, lt: end };
}

/** 上映枠の自動補充と、期限切れの仮押さえの解除 */
async function prepare(now: Date) {
  // 並行して実行
  await Promise.all([
    ensureUpcomingScreenings(),
    prisma.screeningSeatLock.deleteMany({
      where: {
        status: 'HELD',
        expiresAt: { lt: now },
      },
    }),
  ]);
}

/** 予約可能な上映回の検索条件 */
function screeningWhere(now: Date, movieId: string | null, date: string | null) {
  const dateRange = date ? jstDateRange(date) : null;
  return {
    status: 'SCHEDULED' as const,
    // 非公開の映画は除く
    movie: { isActive: true, ...(movieId ? { slug: movieId } : {}) },
    startTime: dateRange ? { gte: dateRange.gte, lt: dateRange.lt, gt: now } : { gt: now },
  };
}

export interface ShowSummary {
  screeningId: string;
  movieId: string;
  movieTitle: string;
  poster?: string;
  date: string;
  time: string;
  dateLabel: string;
  format: string;
  theaterId: TheaterId;
  theaterName: string;
  conceptName: string;
  screen: string;
  remainingSeats: number;
}

/** 上映中ボード用の上映回一覧（空席数つき、3劇場以外は除く） */
export async function listUpcomingShows(): Promise<ShowSummary[]> {
  const now = new Date();
  await prepare(now);
  // 1回の SQL で取得（空席数＝座席数−押さえ済み座席数）
  const rows = await prisma.$queryRaw<
    {
      id: bigint;
      start_time: Date;
      format: ScreeningFormat;
      slug: string;
      title_ja: string;
      poster_image_url: string | null;
      screen_number: number;
      concept_name: string;
      theater_name: string | null;
      remaining: number;
    }[]
  >`
    SELECT sc.id, sc.start_time, sc.format::text AS format,
           m.slug, m.title_ja, m.poster_image_url,
           s.screen_number, s.concept_name, t.name AS theater_name,
           (SELECT count(*)::int FROM seats se WHERE se.screen_id = s.id)
             - (SELECT count(*)::int FROM screening_seat_locks l WHERE l.screening_id = sc.id) AS remaining
    FROM screenings sc
    JOIN movies m ON m.id = sc.movie_id
    JOIN screens s ON s.id = sc.screen_id
    LEFT JOIN theaters t ON t.id = s.theater_id
    WHERE sc.status = 'SCHEDULED' AND m.is_active AND sc.start_time > (${now}::timestamptz AT TIME ZONE 'UTC')
    ORDER BY sc.start_time`;
  return rows.flatMap((row) => {
    const theaterName = row.theater_name ?? '';
    const theaterId = THEATER_ID_BY_NAME[theaterName];
    if (!theaterId) return [];
    return [
      {
        screeningId: row.id.toString(),
        movieId: row.slug,
        movieTitle: row.title_ja,
        poster: row.poster_image_url ?? undefined,
        date: formatIsoDate(row.start_time),
        time: formatTime(row.start_time),
        dateLabel: formatDateLabel(row.start_time),
        format: FORMAT_LABEL[row.format],
        theaterId,
        theaterName,
        conceptName: row.concept_name,
        screen: `Screen ${row.screen_number}`,
        remainingSeats: Math.max(0, row.remaining),
      },
    ];
  });
}

/** 予約画面用の上映回一覧（座席の明細・券種つき） */
export async function listScreeningsWithSeats(movieId: string | null, date: string | null) {
  const now = new Date();
  await prepare(now);
  // 座席はスクリーンごとに1回だけ読む
  const [ticketTypes, screenings] = await Promise.all([
    prisma.ticketType.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    }),
    prisma.screening.findMany({
      where: screeningWhere(now, movieId, date),
      orderBy: { startTime: 'asc' },
      // 必要な列だけ選ぶ
      select: {
        id: true,
        screenId: true,
        startTime: true,
        format: true,
        movie: { select: { slug: true, titleJa: true, posterImageUrl: true, durationMinutes: true } },
        screen: { select: { screenNumber: true, conceptName: true, theater: { select: { name: true } } } },
      },
    }),
  ]);

  const screenIds = [...new Set(screenings.map((screening) => screening.screenId))];
  const [allSeats, allLocks] = await Promise.all([
    prisma.seat.findMany({
      where: { screenId: { in: screenIds } },
      orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
    }),
    prisma.screeningSeatLock.findMany({
      where: { screeningId: { in: screenings.map((screening) => screening.id) } },
      select: { screeningId: true, seatId: true, status: true },
    }),
  ]);
  const seatsByScreen = new Map<string, typeof allSeats>();
  for (const seat of allSeats) {
    const key = seat.screenId.toString();
    seatsByScreen.set(key, [...(seatsByScreen.get(key) ?? []), seat]);
  }
  const locksByScreening = new Map<string, typeof allLocks>();
  for (const lock of allLocks) {
    const key = lock.screeningId.toString();
    locksByScreening.set(key, [...(locksByScreening.get(key) ?? []), lock]);
  }

  const options = screenings
    .map((screening) => {
      const theaterName = screening.screen.theater?.name ?? '';
      const theaterId = THEATER_ID_BY_NAME[theaterName];
      if (!theaterId) return null;

      const lockBySeatId = new Map(
        (locksByScreening.get(screening.id.toString()) ?? []).map((lock) => [lock.seatId.toString(), lock]),
      );
      const seats = (seatsByScreen.get(screening.screenId.toString()) ?? []).map((seat) => {
        const lock = lockBySeatId.get(seat.id.toString());
        return {
          id: `${seat.rowLabel}${seat.seatNumber}`,
          dbId: seat.id.toString(),
          row: seat.rowLabel,
          number: seat.seatNumber,
          isPremium: seat.isPremium,
          isAccessible: seat.isAccessible,
          status: lock?.status ?? 'AVAILABLE',
        };
      });
      const remainingSeats = seats.filter((seat) => seat.status === 'AVAILABLE').length;
      const time = formatTime(screening.startTime);
      const date = formatIsoDate(screening.startTime);

      return {
        screeningId: screening.id.toString(),
        screeningKey: `${screening.id}`,
        movieId: screening.movie.slug,
        movieTitle: screening.movie.titleJa,
        poster: screening.movie.posterImageUrl ?? undefined,
        duration: screening.movie.durationMinutes,
        theaterId,
        theaterName,
        screen: `Screen ${screening.screen.screenNumber}`,
        screenNumber: screening.screen.screenNumber,
        conceptName: screening.screen.conceptName,
        time,
        format: FORMAT_LABEL[screening.format],
        date,
        dateLabel: formatDateLabel(screening.startTime),
        remainingSeats,
        seats,
        ticketTypes: ticketTypes.map((ticket) => ({
          id: ticket.id.toString(),
          dbId: ticket.id.toString(),
          nameJa: ticket.nameJa,
          basePrice: ticket.basePrice,
        })),
        isApiBacked: true,
      };
    })
    .filter(Boolean);

  return { screenings: options, ticketTypes };
}
