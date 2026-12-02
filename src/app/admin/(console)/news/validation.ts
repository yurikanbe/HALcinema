/**
 * お知らせ作成・編集の入力チェック（クライアントとサーバーで共通）
 *  下書き保存：必須が空でも保存できる（文字数だけ確認）
 *  配信する：E0001・E0002・E0070・E0075
 *  予約する：E0001・E0071・E0075・E0070
 */
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';

export type AnnouncementTargetValue = 'ALL_MEMBERS' | 'CREATOR_FANS' | 'MOVIE_BOOKERS';
export type SubmitMode = 'draft' | 'send' | 'schedule';

export const TITLE_MAX = 50;
export const BODY_MAX = 1000;

export const TARGET_LABEL: Record<AnnouncementTargetValue, string> = {
  ALL_MEMBERS: '全会員',
  CREATOR_FANS: '推し登録者',
  MOVIE_BOOKERS: '特定作品の予約者',
};

export interface AnnouncementInput {
  title: string;
  body: string;
  relatedMovieId: string;
  target: AnnouncementTargetValue;
  targetCreatorId: string;
  targetMovieId: string;
  sendInApp: boolean;
  sendEmail: boolean;
  timing: 'now' | 'schedule';
  /** 配信日時。日本時間の 'yyyy-mm-ddThh:mm'。timing が schedule のとき */
  scheduledAt: string;
}

/** 日本時間の 'yyyy-mm-ddThh:mm' を Date にする。不正なら null */
export function parseScheduledAt(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+09:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function channelsLabel(input: { sendInApp: boolean; sendEmail: boolean }): string {
  return [input.sendInApp ? 'アプリ内通知' : '', input.sendEmail ? 'メール' : ''].filter(Boolean).join('・');
}

/** recipientCount は配信人数（わかっているとき）。0 なら E0070 */
export function validateAnnouncement(input: AnnouncementInput, mode: SubmitMode, now: Date, recipientCount: number | null): FieldErrors {
  const e: FieldErrors = {};
  if (input.title.length > TITLE_MAX) e.title = msg('E0002', 'タイトル', TITLE_MAX);
  if (input.body.length > BODY_MAX) e.body = msg('E0002', '本文', BODY_MAX);
  if (mode === 'draft') return e;

  if (!input.title.trim()) e.title = msg('E0001', 'タイトル');
  if (!input.body.trim()) e.body = msg('E0001', '本文');
  if (input.target === 'CREATOR_FANS' && !input.targetCreatorId) e.targetCreatorId = msg('E0001', '対象の人物');
  if (input.target === 'MOVIE_BOOKERS' && !input.targetMovieId) e.targetMovieId = msg('E0001', '対象の映画');

  if (mode === 'schedule') {
    const at = parseScheduledAt(input.scheduledAt);
    if (!input.scheduledAt) e.scheduledAt = msg('E0001', '配信日時');
    else if (!at || at.getTime() <= now.getTime() || at.getMinutes() % 5 !== 0) e.scheduledAt = msg('E0071');
  }
  if (!input.sendInApp && !input.sendEmail) e.channels = msg('E0075');
  if (!e.targetCreatorId && !e.targetMovieId && recipientCount === 0) e.recipients = msg('E0070');
  return e;
}
