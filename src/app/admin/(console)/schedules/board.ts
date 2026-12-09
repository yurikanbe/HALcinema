// 並べ替えモード（シアターごとの1日のタイムライン）で使う計算。画面とサーバーで共通

/** 表示の始まり（営業日の 9:00）。分は営業日の 0:00 から数える */
export const BOARD_START = 9 * 60;
/** 表示の終わり（翌 1:00） */
export const BOARD_END = 25 * 60;
/** 動かす単位（分） */
export const BOARD_STEP = 5;
/** 入れ替えの時間（分）。同じスクリーンの前後の回はこれ以上あける */
export const BOARD_TURNOVER = 15;

export interface BoardItem {
  /** 既存の上映は上映ID、追加した上映は 'new-1' など */
  key: string;
  screenId: string;
  /** 営業日の 0:00 からの開始（分）。24:00 を超えると翌日 */
  start: number;
  duration: number;
}

/** 分を5分単位に丸める */
export function snapMinute(minute: number): number {
  return Math.round(minute / BOARD_STEP) * BOARD_STEP;
}

/** 開始を表示範囲に収める（終わりが翌 1:00 を超えないように） */
export function clampStart(start: number, duration: number): number {
  return Math.min(Math.max(start, BOARD_START), Math.max(BOARD_START, BOARD_END - duration));
}

/** 分を HH:mm にする（24:00 を超えた分は翌日の時刻） */
export function minuteLabel(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 入れ替え時間を含めて、同じスクリーンで重なっている上映の key と相手の key */
export function findConflicts(items: BoardItem[]): Map<string, string> {
  const conflicts = new Map<string, string>();
  const byScreen = new Map<string, BoardItem[]>();
  for (const item of items) byScreen.set(item.screenId, [...(byScreen.get(item.screenId) ?? []), item]);
  for (const list of byScreen.values()) {
    const sorted = [...list].sort((a, b) => a.start - b.start);
    // それまででいちばん遅く終わる回と比べる（長い回が後ろの複数の回にかぶる場合も拾う）
    let latest: BoardItem | null = null;
    for (const cur of sorted) {
      if (latest && cur.start < latest.start + latest.duration + BOARD_TURNOVER) {
        conflicts.set(cur.key, latest.key);
        if (!conflicts.has(latest.key)) conflicts.set(latest.key, cur.key);
      }
      if (!latest || cur.start + cur.duration > latest.start + latest.duration) latest = cur;
    }
  }
  return conflicts;
}
