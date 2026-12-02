/**
 * 上映スケジュール登録・編集の入力チェック（クライアントとサーバーで共通）
 * 重なり（E0033・E0034）はデータが必要なので、サーバー側（actions.ts）で行う。
 */
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';
import { isDateString, isTimeString } from './time';

export interface ScreeningInput {
  movieId: string;
  screenId: string;
  date: string;
  time: string;
  bulk: boolean;
  endDate: string;
  weekdays: number[];
}

export interface ScreeningCheckContext {
  /** 今日（JST）。'yyyy-mm-dd' */
  today: string;
  /** 選んだ映画の公開日。なければ '' */
  releaseDate: string;
  /** 上映日を今日以降にそろえるか（編集で日付を変えていないときは false） */
  checkPast: boolean;
  /** 開始時刻が5分刻みかを確認するか（編集で時刻を変えていないときは false） */
  checkStep?: boolean;
}

export function validateScreening(input: ScreeningInput, ctx: ScreeningCheckContext): FieldErrors {
  const e: FieldErrors = {};
  if (!input.movieId) e.movieId = msg('E0001', '映画');
  if (!input.screenId) e.screenId = msg('E0001', 'スクリーン');
  if (!input.date) e.date = msg('E0001', '上映日');
  else if (!isDateString(input.date)) e.date = msg('E0003', '上映日');
  if (!input.time) e.time = msg('E0001', '開始時刻');
  else if (!isTimeString(input.time)) e.time = msg('E0003', '開始時刻');
  else if (ctx.checkStep !== false && Number(input.time.slice(3)) % 5 !== 0) e.time = msg('E0003', '開始時刻');

  if (!e.date) {
    if (ctx.checkPast && input.date < ctx.today) e.date = msg('E0030');
    else if (ctx.releaseDate && input.date < ctx.releaseDate) e.date = msg('E0031');
  }

  if (input.bulk) {
    if (!input.endDate) e.endDate = msg('E0001', '終了日');
    else if (!isDateString(input.endDate)) e.endDate = msg('E0003', '終了日');
    else if (!e.date && input.endDate < input.date) e.endDate = msg('E0032');
    if (input.weekdays.length === 0) e.weekdays = msg('E0001', '曜日');
  }
  return e;
}
