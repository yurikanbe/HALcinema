'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';

/** 停止理由の最大文字数（users.suspended_reason は 200 字） */
const REASON_MAX = 200;

export type MemberActionResult = { ok: true } | { ok: false; error: string };

/** 会員だけを更新し、名前と会員番号を返す（会員でなければ null） */
async function updateMember(id: string, data: Prisma.UserUpdateInput) {
  try {
    return await prisma.user.update({ where: { id, role: 'MEMBER' }, data, select: { name: true, memberId: true } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') return null;
    throw e;
  }
}

/** 会員を利用停止にする（権限が必要。理由と日時を記録） */
export async function suspendMember(id: string, reason: string): Promise<MemberActionResult> {
  const actor = await requireAdminAction({ permission: 'members.suspend' });
  const text = String(reason ?? '').trim();
  if (!text) return { ok: false, error: msg('E0001', '停止理由') };
  if (text.length > REASON_MAX) return { ok: false, error: msg('E0002', '停止理由', REASON_MAX) };

  // 対象は会員のみ（運営アカウントは、アカウント画面で扱う）
  const member = await updateMember(id, { status: 'SUSPENDED', suspendedReason: text, suspendedAt: new Date() });
  if (!member) return { ok: false, error: msg('E0006') };
  await recordAudit(actor, { action: 'MEMBER_SUSPEND', targetType: 'member', targetId: id, summary: `${member.name}（${member.memberId}）を利用停止（理由: ${text}）` });

  revalidatePath(adminRoutes.members());
  revalidatePath(adminRoutes.memberDetail(id));
  return { ok: true };
}

/** 停止の解除。停止理由・停止日時は記録として残す */
export async function resumeMember(id: string): Promise<MemberActionResult> {
  const actor = await requireAdminAction({ permission: 'members.suspend' });
  const member = await updateMember(id, { status: 'ACTIVE' });
  if (!member) return { ok: false, error: msg('E0006') };
  await recordAudit(actor, { action: 'MEMBER_RESUME', targetType: 'member', targetId: id, summary: `${member.name}（${member.memberId}）の利用停止を解除` });

  revalidatePath(adminRoutes.members());
  revalidatePath(adminRoutes.memberDetail(id));
  return { ok: true };
}
