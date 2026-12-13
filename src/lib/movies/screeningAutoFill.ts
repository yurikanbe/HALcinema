import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import moviesData from '@/data/movies.json';
import { THEATER_ID_BY_NAME } from '@/lib/booking/pricing';
import { demandFactors, planDay, toFormats, type PlanMovie, type PlanScreen } from '@/lib/movies/scheduleBuilder';
import { recentOccupancyByMovie } from '@/lib/movies/occupancy';

/** 自動で組む日数（今日を含む） */
export const AUTO_FILL_DAYS = 7;
// 補充を同時に1つだけ動かすためのロック番号（任意の固定値）
export const AUTO_FILL_LOCK_KEY = 2026_1208;

// 作品ごとの字幕・吹替（DB には持っていないので固定データから読む）
const FORMAT_LABELS = new Map((moviesData as { id: string; formats?: string[] | null }[]).map((m) => [m.id, m.formats]));

/** 作品（slug）の上映形式の一覧（字幕・吹替があれば交互に使う） */
export function formatsForSlug(slug: string) {
  return toFormats(FORMAT_LABELS.get(slug));
}

/** 日本時間の YYYY-MM-DD */
function toIsoDateJst(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Tokyo',
  }).format(date);
}

/** 日付（YYYY-MM-DD）に日数を足す */
function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00+09:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDateJst(date);
}

/** 日本時間の日付の0時に分を足した日時 */
function atMinute(isoDate: string, minute: number): Date {
  return new Date(new Date(`${isoDate}T00:00:00+09:00`).getTime() + minute * 60000);
}

/** 対象の日にある上映回（中止したものも含む） */
function loadExisting(db: Prisma.TransactionClient, dates: string[]) {
  return db.screening.findMany({
    where: {
      startTime: { gte: atMinute(dates[0], 0), lt: atMinute(addDaysIso(dates[dates.length - 1], 1), 0) },
    },
    select: { screenId: true, startTime: true, movieId: true, status: true },
  });
}

type ExistingScreening = Awaited<ReturnType<typeof loadExisting>>[number];

/** 対象の日のうち、上映回が1件もないスクリーンを日付ごとに返す */
function findEmptyScreens(existing: ExistingScreening[], dates: string[], screenIds: bigint[]) {
  // 中止した枠も「ある」と数える（すべて中止した日に、また補充しないようにする）
  const filled = new Set(existing.map((s) => `${toIsoDateJst(s.startTime)}|${s.screenId}`));
  const empty = new Map<string, bigint[]>();
  for (const date of dates) {
    const ids = screenIds.filter((id) => !filled.has(`${date}|${id}`));
    if (ids.length > 0) empty.set(date, ids);
  }
  return empty;
}

/** 稼働中でシアターの分かるスクリーン */
async function loadScreens(db: Prisma.TransactionClient) {
  const screens = await db.screen.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { screenNumber: 'asc' },
    select: { id: true, theater: { select: { name: true } } },
  });
  const orderByType = new Map<string, number>();
  return screens.flatMap((s) => {
    const theaterType = THEATER_ID_BY_NAME[s.theater?.name ?? ''];
    if (!theaterType) return [];
    const order = orderByType.get(theaterType) ?? 0;
    orderByType.set(theaterType, order + 1);
    return [{ id: s.id, plan: { key: s.id.toString(), theaterType, order } satisfies PlanScreen }];
  });
}

/** 公開中で上映シアターが決まっている作品（demand は直近の埋まり具合の倍率） */
async function loadMovies(db: Prisma.TransactionClient, demand: Map<string, number>): Promise<PlanMovie[]> {
  const movies = await db.movie.findMany({
    where: { isActive: true, releaseDate: { not: null } },
    select: { id: true, slug: true, durationMinutes: true, releaseDate: true, screeningEndDate: true, theaterTypes: true },
  });
  return movies.map((m) => ({
    key: m.id.toString(),
    durationMinutes: m.durationMinutes,
    releaseDate: m.releaseDate!.toISOString().slice(0, 10),
    endDate: m.screeningEndDate ? m.screeningEndDate.toISOString().slice(0, 10) : null,
    theaterTypes: m.theaterTypes,
    formats: formatsForSlug(m.slug),
    demand: demand.get(m.id.toString()) ?? 1,
  }));
}

/** 今日から指定日数のうち、上映回のないスクリーンに自動で上映回を組む。作った件数を返す */
export async function ensureUpcomingScreenings(days: number = AUTO_FILL_DAYS): Promise<number> {
  const today = toIsoDateJst(new Date());
  const dates = Array.from({ length: days }, (_, i) => addDaysIso(today, i));

  // 先にロックなしで確かめ、埋まっていればすぐ戻る（2つの問い合わせは並行で）
  const [screens, existingNow] = await Promise.all([loadScreens(prisma), loadExisting(prisma, dates)]);
  const screenIds = screens.map((s) => s.id);
  if (findEmptyScreens(existingNow, dates, screenIds).size === 0) return 0;

  // 直近の埋まり具合（よく埋まる作品は回を多めにする）。トランザクションを短くするため先に集める
  const demand = demandFactors(await recentOccupancyByMovie());

  // 同時に呼ばれても二重に作らないよう、ロックを取ってから確かめ直して作る
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUTO_FILL_LOCK_KEY})`;
    const existing = await loadExisting(tx, dates);
    const empty = findEmptyScreens(existing, dates, screenIds);
    if (empty.size === 0) return 0;
    const movies = await loadMovies(tx, demand);

    const data: Prisma.ScreeningCreateManyInput[] = [];
    for (const [date, ids] of empty) {
      // その日すでにある回も数に入れて、作品の偏りを抑える
      const counts = new Map<string, number>();
      for (const s of existing) {
        if (s.status === 'CANCELLED' || toIsoDateJst(s.startTime) !== date) continue;
        counts.set(s.movieId.toString(), (counts.get(s.movieId.toString()) ?? 0) + 1);
      }
      const targets = screens.filter((s) => ids.includes(s.id)).map((s) => s.plan);
      for (const show of planDay(date, targets, movies, counts)) {
        data.push({
          movieId: BigInt(show.movieKey),
          screenId: BigInt(show.screenKey),
          startTime: atMinute(date, show.startMinute),
          endTime: atMinute(date, show.endMinute),
          format: show.format,
          status: 'SCHEDULED',
        });
      }
    }
    if (data.length > 0) await tx.screening.createMany({ data });
    return data.length;
  }, { timeout: 20000 });
}
