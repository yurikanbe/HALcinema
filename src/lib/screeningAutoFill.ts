import { Prisma, ScreeningFormat } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import schedules from '@/data/schedules.json';

const RESERVABLE_DAY_COUNT = 4;
// 補充を同時に1つだけ動かすためのロック番号（任意の固定値）
const AUTO_FILL_LOCK_KEY = 2026_1208;

const THEATER_CONCEPT_NAMES: Record<string, string> = {
  starry: 'Starry',
  abyss: 'Abyss',
  cyber: 'Cyber',
};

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

/** 上映形式の文字列を列挙型にする */
function toScreeningFormat(format: string): ScreeningFormat {
  if (format.includes('吹替')) return 'DUBBED';
  if (format.includes('字幕')) return 'SUBTITLED';
  return 'ORIGINAL';
}

/** 日本時間の日付と時刻から Date を作る */
function toDateTime(isoDate: string, time: string): Date {
  return new Date(`${isoDate}T${time}:00+09:00`);
}

/** 日時に分を足す */
function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

/** 「Screen 2」からスクリーン番号を取り出す */
function parseScreenNumber(screen: string): number {
  const match = screen.match(/(\d+)/);
  return match ? Number(match[1]) : 1;
}

/** 対象の日のうち、上映回が1件もない日を返す */
async function findMissingDates(db: Prisma.TransactionClient, targetDates: string[]): Promise<string[]> {
  // 中止した枠も「ある」と数える（枠をすべて中止した日に、また補充して重ならないようにする）
  const existingDates = await db.screening.findMany({
    where: {
      startTime: {
        gte: new Date(`${targetDates[0]}T00:00:00+09:00`),
        lt: new Date(`${addDaysIso(targetDates[targetDates.length - 1], 1)}T00:00:00+09:00`),
      },
    },
    select: { startTime: true },
  });
  const existingDateSet = new Set(existingDates.map((s) => toIsoDateJst(s.startTime)));
  return targetDates.filter((date) => !existingDateSet.has(date));
}

/** 予約できる期間で上映回がない日を schedules.json から補充する */
export async function ensureUpcomingScreenings(): Promise<void> {
  const today = toIsoDateJst(new Date());
  const targetDates = Array.from({ length: RESERVABLE_DAY_COUNT }, (_, i) => addDaysIso(today, i));

  if ((await findMissingDates(prisma, targetDates)).length === 0) return;

  // 同時に呼ばれても二重に作らないよう、ロックを取ってから確かめ直して作る
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUTO_FILL_LOCK_KEY})`;
    const missingDates = await findMissingDates(tx, targetDates);
    if (missingDates.length === 0) return;
    const screenings = await buildScreenings(tx, missingDates);
    if (screenings.length > 0) await tx.screening.createMany({ data: screenings });
  }, { timeout: 20000 });
}

/** schedules.json をもとに、指定した日の上映回のデータを作る */
async function buildScreenings(db: Prisma.TransactionClient, missingDates: string[]) {
  const [movies, screens] = await Promise.all([
    db.movie.findMany({ select: { id: true, slug: true } }),
    // 稼働中のスクリーンにだけ補充する（停止中のスクリーンには補充しない）
    db.screen.findMany({ where: { status: 'ACTIVE' }, select: { id: true, conceptName: true } }),
  ]);
  const movieIdBySlug = new Map(movies.map((m) => [m.slug, m.id]));
  const screenIdByKey = new Map(screens.map((s) => [s.conceptName, s.id]));

  const screenings: {
    movieId: bigint;
    screenId: bigint;
    startTime: Date;
    endTime: Date;
    format: ScreeningFormat;
    status: 'SCHEDULED';
  }[] = [];

  for (const date of missingDates) {
    for (const schedule of schedules) {
      const conceptName = `${THEATER_CONCEPT_NAMES[schedule.theaterId]} ${parseScreenNumber(schedule.screen)}`;
      const screenId = screenIdByKey.get(conceptName);
      if (!screenId) continue;

      for (const show of schedule.shows) {
        const movieId = movieIdBySlug.get(show.movieId);
        if (!movieId) continue;

        const startTime = toDateTime(date, show.start);
        const endTime = addMinutes(startTime, show.duration);

        screenings.push({
          movieId,
          screenId,
          startTime,
          endTime,
          format: toScreeningFormat(show.format),
          status: 'SCHEDULED',
        });
      }
    }
  }

  return screenings;
}
