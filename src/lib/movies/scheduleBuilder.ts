import type { ScreeningFormat } from '@prisma/client';

// 上映スケジュールの自動編成（DB に依存しない計算部分）

/** 最初の回の開始（10:00） */
export const OPEN_MINUTE = 10 * 60;
/** 最終回が終わっていなければならない時刻（24:00） */
export const CLOSE_MINUTE = 24 * 60;
/** 入れ替えの時間（分） */
export const TURNOVER_MINUTES = 15;
/** 同じシアター内でスクリーンごとに開始をずらす幅（分） */
const STAGGER_MINUTES = 15;

export interface PlanMovie {
  key: string;
  durationMinutes: number;
  /** 公開日 YYYY-MM-DD */
  releaseDate: string;
  /** 上映終了日 YYYY-MM-DD。なければ終了日なし */
  endDate: string | null;
  theaterTypes: string[];
  /** 回ごとに順番に使う上映形式 */
  formats: ScreeningFormat[];
  /** 直近の埋まり具合から決めた上映の多さの倍率（なければ 1） */
  demand?: number;
}

export interface PlanScreen {
  key: string;
  theaterType: string;
  /** シアター内での並び順（0 始まり） */
  order: number;
}

export interface PlannedShow {
  movieKey: string;
  screenKey: string;
  startMinute: number;
  endMinute: number;
  format: ScreeningFormat;
}

/** 2つの日付（YYYY-MM-DD）の差（日数） */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/** 公開からの日数で決める上映の多さ（新作ほど多い） */
export function releaseWeight(releaseDate: string, date: string): number {
  const days = daysBetween(releaseDate, date);
  if (days < 7) return 4;
  if (days < 28) return 2;
  return 1;
}

/** 埋まり具合を見る期間（日） */
export const OCCUPANCY_DAYS = 14;
/** 倍率を出すのに必要な座席数の合計（少ない作品は実績が足りないので 1 のまま） */
export const DEMAND_MIN_CAPACITY = 100;
/** 倍率の下限と上限 */
export const DEMAND_MIN = 0.5;
export const DEMAND_MAX = 2;
/** 平均との差1ポイントあたりの倍率の変化（平均より20ポイント高ければ 1.5 倍） */
const DEMAND_SENSITIVITY = 2.5;

/** 作品ごとの埋まり具合と全体の平均との差から、上映の多さの倍率を出す（差が小さければ 1 に近い） */
export function demandFactors(stats: Map<string, { reserved: number; capacity: number }>): Map<string, number> {
  let reserved = 0;
  let capacity = 0;
  for (const s of stats.values()) {
    reserved += s.reserved;
    capacity += s.capacity;
  }
  const factors = new Map<string, number>();
  const average = capacity > 0 ? reserved / capacity : 0;
  if (average <= 0) return factors;
  for (const [key, s] of stats) {
    if (s.capacity < DEMAND_MIN_CAPACITY) continue;
    const factor = Math.round((1 + (s.reserved / s.capacity - average) * DEMAND_SENSITIVITY) * 10) / 10;
    if (factor !== 1) factors.set(key, Math.min(DEMAND_MAX, Math.max(DEMAND_MIN, factor)));
  }
  return factors;
}

/** その日に上映できる作品か */
export function isShowable(movie: PlanMovie, date: string): boolean {
  if (movie.releaseDate > date) return false;
  if (movie.endDate && movie.endDate < date) return false;
  return movie.durationMinutes > 0 && movie.theaterTypes.length > 0;
}

/** 分を5分単位に切り上げる */
function ceilTo5(minute: number): number {
  return Math.ceil(minute / 5) * 5;
}

/** 1日分の上映回を組む。counts にはその日すでにある回数を作品ごとに入れておく */
export function planDay(
  date: string,
  screens: PlanScreen[],
  movies: PlanMovie[],
  counts: Map<string, number> = new Map(),
): PlannedShow[] {
  const showable = movies.filter((m) => isShowable(m, date));
  // 新しさの重みに、埋まり具合の倍率をかける
  const weight = new Map(showable.map((m) => [m.key, releaseWeight(m.releaseDate, date) * (m.demand ?? 1)]));
  const shows: PlannedShow[] = [];

  // スクリーンを横断して、いちばん早く空くスクリーンから順に埋める
  const cursors = screens
    .map((screen) => ({
      screen,
      next: OPEN_MINUTE + screen.order * STAGGER_MINUTES,
      last: '',
      candidates: showable.filter((m) => m.theaterTypes.includes(screen.theaterType)),
    }))
    .filter((c) => c.candidates.length > 0);

  while (cursors.length > 0) {
    cursors.sort((a, b) => a.next - b.next || a.screen.key.localeCompare(b.screen.key));
    const cursor = cursors[0];
    const fits = cursor.candidates.filter((m) => cursor.next + m.durationMinutes <= CLOSE_MINUTE);
    if (fits.length === 0) {
      cursors.shift();
      continue;
    }

    // 上映回数 ÷ 重み が小さい作品を選ぶ（同点なら直前と違う作品、新しい作品の順）
    const score = (m: PlanMovie) => (counts.get(m.key) ?? 0) / weight.get(m.key)!;
    fits.sort(
      (a, b) =>
        score(a) - score(b) ||
        Number(a.key === cursor.last) - Number(b.key === cursor.last) ||
        b.releaseDate.localeCompare(a.releaseDate) ||
        a.key.localeCompare(b.key),
    );
    const movie = fits[0];
    const count = counts.get(movie.key) ?? 0;
    const endMinute = cursor.next + movie.durationMinutes;

    shows.push({
      movieKey: movie.key,
      screenKey: cursor.screen.key,
      startMinute: cursor.next,
      endMinute,
      format: movie.formats[count % movie.formats.length],
    });
    counts.set(movie.key, count + 1);
    cursor.last = movie.key;
    cursor.next = ceilTo5(endMinute + TURNOVER_MINUTES);
  }

  return shows;
}

/** 表記（字幕・吹替）の一覧を上映形式にする。どちらもなければオリジナル */
export function toFormats(labels: string[] | null | undefined): ScreeningFormat[] {
  const formats: ScreeningFormat[] = [];
  if (labels?.includes('字幕')) formats.push('SUBTITLED');
  if (labels?.includes('吹替')) formats.push('DUBBED');
  return formats.length > 0 ? formats : ['ORIGINAL'];
}
