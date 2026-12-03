/**
 * 上映スケジュールで使う日本時間（JST）の日付・時刻の計算。
 * 日付は 'yyyy-mm-dd'、時刻は 'HH:MM' の文字列で扱う。
 * 営業日は 9:00 に始まり、翌 1:00（25:00）までを同じ日として扱う。
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function jstDateString(date: Date): string {
  return dateFmt.format(date);
}

export function jstTimeString(date: Date): string {
  return timeFmt.format(date);
}

/** JST の日付＋時刻から Date を作る */
export function jstDateTime(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+09:00`);
}

export function isDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

export function isTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** 曜日（0=日 … 6=土） */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** その日を含む週の月曜日 */
export function mondayOf(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

/** いまの営業日（朝9時前は前日扱い） */
export function currentBusinessDate(now = new Date()): string {
  return jstDateString(new Date(now.getTime() - 9 * HOUR_MS));
}

/** 'M/D' の表記（E0034 の日付一覧用） */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;
/** フォームで並べる順（月〜日）。値は weekdayOf と同じ（0=日） */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** 開始時刻に上映時間（分）を足した終了時刻の表示。24時を超えたら「翌 01:30」 */
export function endTimeLabel(time: string, minutes: number): string {
  if (!isTimeString(time) || !Number.isFinite(minutes)) return '';
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const day = Math.floor(total / 1440);
  const t = total % 1440;
  const text = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return day > 0 ? `翌 ${text}` : text;
}
