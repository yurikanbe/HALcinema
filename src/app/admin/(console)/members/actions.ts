'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';

/** 停止理由の最大文字数（users.suspended_reason は 200 字） */
const REASON_MAX = 200;

export type MemberActionResult = { ok: true } | { ok: false; error: string };

/**
 * 会員の利用停止（運営管理者のみ）。status・停止理由・停止日時を記録する。
 * 停止した会員は新しくログインできない（auth.ts の authorize）。停止理由は運営だけが見られる記録として残る。
 */
export async function suspendMember(id: string, reason: string): Promise<MemberActionResult> {
  await requireAdminAction({ adminOnly: true });
  const text = String(reason ?? '').trim();
  if (!text) return { ok: false, error: msg('E0001', '停止理由') };
  if (text.length > REASON_MAX) return { ok: false, error: msg('E0002', '停止理由', REASON_MAX) };

  // 対象は会員のみ（運営アカウントは、アカウント画面で扱う）
  const result = await prisma.user.updateMany({
    where: { id, role: 'MEMBER' },
    data: { status: 'SUSPENDED', suspendedReason: text, suspendedAt: new Date() },
  });
  if (result.count === 0) return { ok: false, error: msg('E0006') };

  revalidatePath(adminRoutes.members());
  revalidatePath(adminRoutes.memberDetail(id));
  return { ok: true };
}

/** 停止の解除。停止理由・停止日時は記録として残す */
export async function resumeMember(id: string): Promise<MemberActionResult> {
  await requireAdminAction({ adminOnly: true });
  const result = await prisma.user.updateMany({ where: { id, role: 'MEMBER' }, data: { status: 'ACTIVE' } });
  if (result.count === 0) return { ok: false, error: msg('E0006') };

  revalidatePath(adminRoutes.members());
  revalidatePath(adminRoutes.memberDetail(id));
  return { ok: true };
}
