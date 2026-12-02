/**
 * 期間（開始日・終了日）の扱い。売上サマリー・予約一覧・会員一覧で使う。
 * 日付は 'yyyy-mm-dd'（日本時間）。開始日の 0:00 から終了日の翌日 0:00 の手前までを対象にする。
 */
import { addDays, isDateString, jstDateString, mondayOf } from '../schedules/time';

export type PeriodError = 'E0060' | null;

export interface Period {
  /** 'yyyy-mm-dd'。空なら指定なし */
  from: string;
  to: string;
  error: PeriodError;
}

/** URL の値から期間を作る。不正な日付は指定なしにし、開始が終了より後なら E0060 */
export function parsePeriod(from: unknown, to: unknown): Period {
  const f = typeof from === 'string' && isDateString(from) ? from : '';
  const t = typeof to === 'string' && isDateString(to) ? to : '';
  return { from: f, to: t, error: f && t && f > t ? 'E0060' : null };
}

/** 期間を DB の絞り込み（上映日時・登録日時）にする。範囲が不正なら null */
export function periodRange(period: Period): { gte?: Date; lt?: Date } | null {
  if (period.error) return null;
  return {
    ...(period.from ? { gte: new Date(`${period.from}T00:00:00+09:00`) } : {}),
    ...(period.to ? { lt: new Date(`${addDays(period.to, 1)}T00:00:00+09:00`) } : {}),
  };
}

export const todayYmd = () => jstDateString(new Date());

/** 「今日」「今週」「今月」のボタンの期間（今週は月曜から、今月は月初から、どれも今日まで） */
export function presets(now = new Date()) {
  const today = jstDateString(now);
  return {
    today: { from: today, to: today },
    week: { from: mondayOf(today), to: today },
    month: { from: `${today.slice(0, 8)}01`, to: today },
  };
}

/** 期間の日数（開始・終了を含む） */
export function daysBetween(from: string, to: string): number {
  return Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000) + 1;
}
