/**
 * 日付ユーティリティ（管理画面は日本時間で日付を区切る）
 * サーバーが UTC で動いていても「本日」「今月」が JST になるようにする。
 */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function jstParts(date: Date) {
  const shifted = new Date(date.getTime() + JST_OFFSET_MS);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth(), d: shifted.getUTCDate() };
}

/** JST の 0:00 を表す Date */
export function startOfJstDay(date = new Date(), addDays = 0): Date {
  const { y, m, d } = jstParts(date);
  return new Date(Date.UTC(y, m, d + addDays) - JST_OFFSET_MS);
}

export function startOfJstMonth(date = new Date(), addMonths = 0): Date {
  const { y, m } = jstParts(date);
  return new Date(Date.UTC(y, m + addMonths, 1) - JST_OFFSET_MS);
}

const fmtDate = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtTime = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
const fmtWeekday = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', weekday: 'short' });

/** 2026/11/20 */
export function formatDate(date: Date | null | undefined): string {
  return date ? fmtDate.format(date) : '—';
}

/** 10:00 */
export function formatTime(date: Date): string {
  return fmtTime.format(date);
}

/** 2026/11/20(金) 10:00 */
export function formatDateTime(date: Date): string {
  return `${fmtDate.format(date)}(${fmtWeekday.format(date)}) ${fmtTime.format(date)}`;
}

/** DB の @db.Date 値（UTC 0:00）を <input type="date"> 用の yyyy-mm-dd にする */
export function toDateInputValue(date: Date | null | undefined): string {
  return date ? date.toISOString().slice(0, 10) : '';
}

/** yyyy-mm-dd を @db.Date に保存する Date（UTC 0:00）にする */
export function fromDateInputValue(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** JST の今日（+addDays 日）を @db.Date の比較用 Date（UTC 0:00）で返す */
export function jstDbDate(addDays = 0, now = new Date()): Date {
  const { y, m, d } = jstParts(now);
  return new Date(Date.UTC(y, m, d + addDays));
}
