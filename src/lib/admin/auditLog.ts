import type { AdminAuditAction } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { AdminUser } from './session';

// 操作の種類の表示名
export const AUDIT_ACTION_LABEL: Record<AdminAuditAction, string> = {
  SCREENING_CREATE: '上映の登録',
  SCREENING_UPDATE: '上映の変更',
  SCREENING_CANCEL: '上映の中止',
  SCHEDULE_AUTO_FILL: '自動編成',
  SCHEDULE_BOARD_SAVE: '並べ替えの保存',
  SCHEDULE_DAY_COPY: '1日分のコピー',
  MOVIE_CREATE: '作品の登録',
  MOVIE_UPDATE: '作品の更新',
  MOVIE_DELETE: '作品の削除',
  MOVIE_VISIBILITY: '作品の公開切り替え',
  PERSON_CREATE: '人物の登録',
  PERSON_UPDATE: '人物の更新',
  PERSON_DELETE: '人物の削除',
  SCREEN_UPDATE: 'スクリーンの更新',
  PRICE_UPDATE: '料金設定の変更',
  ACCOUNT_CREATE: 'アカウントの登録',
  ACCOUNT_UPDATE: 'アカウントの更新',
  MEMBER_SUSPEND: '会員の利用停止',
  MEMBER_RESUME: '会員の停止解除',
  ANNOUNCEMENT_SEND: '会員へのお知らせ配信',
  ANNOUNCEMENT_SCHEDULE: '会員へのお知らせ予約',
  ANNOUNCEMENT_DELETE: '会員へのお知らせ削除',
  SITE_NEWS_CREATE: 'サイトのお知らせ登録',
  SITE_NEWS_UPDATE: 'サイトのお知らせ更新',
  SITE_NEWS_DELETE: 'サイトのお知らせ削除',
  CONCESSION_SOLD_OUT: 'フードの売り切れ',
  CONCESSION_RESTOCK: 'フードの販売再開',
  ROLE_CREATE: 'ロールの登録',
  ROLE_UPDATE: 'ロールの更新',
  ROLE_DELETE: 'ロールの削除',
  FACILITY_CREATE: '設備の登録',
  FACILITY_UPDATE: '設備の更新',
  FACILITY_DELETE: '設備の削除',
  FACILITY_LOG: '設備の点検・故障の記録',
  MAIL_RETRY: 'メールの再送',
};

// 絞り込みで並べる、画面ごとのまとまり
export const AUDIT_ACTION_GROUPS: { label: string; actions: AdminAuditAction[] }[] = [
  {
    label: '上映スケジュール',
    actions: ['SCREENING_CREATE', 'SCREENING_UPDATE', 'SCREENING_CANCEL', 'SCHEDULE_AUTO_FILL', 'SCHEDULE_BOARD_SAVE', 'SCHEDULE_DAY_COPY'],
  },
  { label: '作品・人物', actions: ['MOVIE_CREATE', 'MOVIE_UPDATE', 'MOVIE_DELETE', 'MOVIE_VISIBILITY', 'PERSON_CREATE', 'PERSON_UPDATE', 'PERSON_DELETE'] },
  { label: 'スクリーン・料金', actions: ['SCREEN_UPDATE', 'PRICE_UPDATE'] },
  { label: '設備', actions: ['FACILITY_CREATE', 'FACILITY_UPDATE', 'FACILITY_DELETE', 'FACILITY_LOG'] },
  {
    label: 'アカウント・会員',
    actions: ['ACCOUNT_CREATE', 'ACCOUNT_UPDATE', 'ROLE_CREATE', 'ROLE_UPDATE', 'ROLE_DELETE', 'MEMBER_SUSPEND', 'MEMBER_RESUME'],
  },
  {
    label: 'お知らせ',
    actions: ['ANNOUNCEMENT_SEND', 'ANNOUNCEMENT_SCHEDULE', 'ANNOUNCEMENT_DELETE', 'SITE_NEWS_CREATE', 'SITE_NEWS_UPDATE', 'SITE_NEWS_DELETE'],
  },
  { label: '館内フード', actions: ['CONCESSION_SOLD_OUT', 'CONCESSION_RESTOCK'] },
  { label: 'メール', actions: ['MAIL_RETRY'] },
];

// 一覧で目立たせる色（登録は青、変更は水色、削除・中止・停止は赤、権限やお金に関わるものは橙）
export const AUDIT_ACTION_BADGE: Record<AdminAuditAction, string> = {
  SCREENING_CREATE: 'adm-badge--blue',
  SCREENING_UPDATE: 'adm-badge--lightblue',
  SCREENING_CANCEL: 'adm-badge--red',
  SCHEDULE_AUTO_FILL: 'adm-badge--gray',
  SCHEDULE_BOARD_SAVE: 'adm-badge--lightblue',
  SCHEDULE_DAY_COPY: 'adm-badge--orange',
  MOVIE_CREATE: 'adm-badge--blue',
  MOVIE_UPDATE: 'adm-badge--lightblue',
  MOVIE_DELETE: 'adm-badge--red',
  MOVIE_VISIBILITY: 'adm-badge--gray',
  PERSON_CREATE: 'adm-badge--blue',
  PERSON_UPDATE: 'adm-badge--lightblue',
  PERSON_DELETE: 'adm-badge--red',
  SCREEN_UPDATE: 'adm-badge--lightblue',
  PRICE_UPDATE: 'adm-badge--orange',
  ACCOUNT_CREATE: 'adm-badge--orange',
  ACCOUNT_UPDATE: 'adm-badge--orange',
  MEMBER_SUSPEND: 'adm-badge--red',
  MEMBER_RESUME: 'adm-badge--green',
  ANNOUNCEMENT_SEND: 'adm-badge--navy',
  ANNOUNCEMENT_SCHEDULE: 'adm-badge--lightblue',
  ANNOUNCEMENT_DELETE: 'adm-badge--red',
  SITE_NEWS_CREATE: 'adm-badge--blue',
  SITE_NEWS_UPDATE: 'adm-badge--lightblue',
  SITE_NEWS_DELETE: 'adm-badge--red',
  CONCESSION_SOLD_OUT: 'adm-badge--gray',
  CONCESSION_RESTOCK: 'adm-badge--green',
  ROLE_CREATE: 'adm-badge--orange',
  ROLE_UPDATE: 'adm-badge--orange',
  ROLE_DELETE: 'adm-badge--red',
  FACILITY_CREATE: 'adm-badge--blue',
  FACILITY_UPDATE: 'adm-badge--lightblue',
  FACILITY_DELETE: 'adm-badge--red',
  FACILITY_LOG: 'adm-badge--gray',
  MAIL_RETRY: 'adm-badge--navy',
};

// 操作の対象の種類
export type AuditTargetType =
  | 'screening'
  | 'schedule'
  | 'movie'
  | 'person'
  | 'screen'
  | 'pricing'
  | 'account'
  | 'role'
  | 'facility'
  | 'mail'
  | 'member'
  | 'announcement'
  | 'siteNews'
  | 'concession';

export interface AuditEntry {
  action: AdminAuditAction;
  targetType: AuditTargetType;
  targetId?: string | null;
  summary: string;
}

/** 操作履歴を1件残す（残せなくても操作そのものは止めない） */
export async function recordAudit(actor: AdminUser, entry: AuditEntry): Promise<void> {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId: actor.id,
        actorName: actor.name.slice(0, 100),
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId?.slice(0, 40) ?? null,
        summary: entry.summary,
      },
    });
  } catch (error) {
    console.error('[audit] 操作履歴を残せませんでした', entry.action, error);
  }
}
