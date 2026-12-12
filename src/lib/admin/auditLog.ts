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
};

// 一覧で目立たせる色
export const AUDIT_ACTION_BADGE: Record<AdminAuditAction, string> = {
  SCREENING_CREATE: 'adm-badge--blue',
  SCREENING_UPDATE: 'adm-badge--lightblue',
  SCREENING_CANCEL: 'adm-badge--red',
  SCHEDULE_AUTO_FILL: 'adm-badge--gray',
  SCHEDULE_BOARD_SAVE: 'adm-badge--lightblue',
  SCHEDULE_DAY_COPY: 'adm-badge--orange',
};

export interface AuditEntry {
  action: AdminAuditAction;
  targetType: 'screening' | 'schedule';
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
        targetId: entry.targetId ?? null,
        summary: entry.summary,
      },
    });
  } catch (error) {
    console.error('[audit] 操作履歴を残せませんでした', entry.action, error);
  }
}
