// 予約サイトの日付表示（実行環境のタイムゾーンによらず、日本時間で表示する）
const TZ = 'Asia/Tokyo';

const fmtTime = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
const fmtIsoDate = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ });
const fmtParts = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  timeZone: TZ,
});

/** Date または ISO 文字列を Date にする */
function toDate(value: Date | string): Date {
  return typeof value === 'string' ? new Date(value) : value;
}

/** 年・月・日・曜日を日本時間で取り出す */
function jstParts(value: Date | string) {
  const parts = fmtParts.formatToParts(toDate(value));
  /** 指定した部分の値を取り出す */
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return { year: get('year'), month: get('month'), day: get('day'), weekday: get('weekday') };
}

/** 10:00 */
export function formatJstTime(value: Date | string): string {
  return fmtTime.format(toDate(value));
}

/** 2026-12-09 */
export function formatJstIsoDate(value: Date | string): string {
  return fmtIsoDate.format(toDate(value));
}

/** 12月9日（水） */
export function formatJstMonthDay(value: Date | string): string {
  const { month, day, weekday } = jstParts(value);
  return `${month}月${day}日（${weekday}）`;
}

/** 2026年12月9日（水） */
export function formatJstFullDate(value: Date | string): string {
  const { year, month, day, weekday } = jstParts(value);
  return `${year}年${month}月${day}日（${weekday}）`;
}
