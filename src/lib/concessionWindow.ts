/** 上映開始後も館内フードを注文できる時間（分） */
export const FOOD_ORDER_AFTER_START_MINUTES = 20;

/** 館内フードの注文時間の区分（上映前・上映直後・上映中盤〜終了・上映終了後） */
export type FoodOrderPhase = 'before' | 'early' | 'closed' | 'after';

/** 上映回の時刻から、いまの注文時間の区分を返す */
export function foodOrderPhase(startTime: Date, endTime: Date, now: Date = new Date()): FoodOrderPhase {
  const t = now.getTime();
  if (t < startTime.getTime()) return 'before';
  if (t >= endTime.getTime()) return 'after';
  if (t < startTime.getTime() + FOOD_ORDER_AFTER_START_MINUTES * 60_000) return 'early';
  return 'closed';
}

/** いま注文できるか（上映開始の20分後から終了までは受け付けない） */
export function canOrderFood(startTime: Date, endTime: Date, now: Date = new Date()): boolean {
  return foodOrderPhase(startTime, endTime, now) !== 'closed';
}

/** 上映前・上映直後で、上映中に食べるための注文ができるか（上映後の注文は鑑賞後ページで受ける） */
export function canOrderFoodForScreening(startTime: Date, endTime: Date, now: Date = new Date()): boolean {
  const phase = foodOrderPhase(startTime, endTime, now);
  return phase === 'before' || phase === 'early';
}
