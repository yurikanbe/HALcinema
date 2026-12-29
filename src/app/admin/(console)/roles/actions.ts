'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { normalizePermissions, permissionLabel } from '@/lib/admin/permissions';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import { sanitizeRole, validateRole, type RoleInput } from './validation';

/** 保存する値（権限は正しいキーだけ・自動で付く権限を足して保存する） */
function toData(input: RoleInput) {
  return { name: input.name, description: input.description || null, permissions: normalizePermissions(input.permissions) };
}

/** 名前の重複（P2002）か */
function isDuplicate(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

/** ロールを登録する（運営管理者のみ） */
export async function createRole(rawInput: RoleInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ adminOnly: true });
  const input = sanitizeRole(rawInput);
  const errors = validateRole(input);
  if (Object.keys(errors).length > 0) return { errors };

  try {
    const data = toData(input);
    const created = await prisma.staffRole.create({ data, select: { id: true } });
    await recordAudit(actor, {
      action: 'ROLE_CREATE',
      targetType: 'role',
      targetId: created.id.toString(),
      summary: `ロール「${data.name}」を登録（権限 ${data.permissions.length}件）`,
    });
  } catch (e) {
    if (isDuplicate(e)) return { errors: { name: msg('E0111') } };
    console.error('[createRole]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  revalidatePath(adminRoutes.roles());
  redirect(`${adminRoutes.roles()}?msg=I0001`);
}

/** ロールを更新する（運営管理者のみ。割り当て済みのアカウントには次の操作からすぐ効く） */
export async function updateRole(idText: string, rawInput: RoleInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ adminOnly: true });
  if (!/^\d{1,18}$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const input = sanitizeRole(rawInput);
  const errors = validateRole(input);
  if (Object.keys(errors).length > 0) return { errors };

  const id = BigInt(idText);
  try {
    const before = await prisma.staffRole.findUnique({ where: { id }, select: { name: true, permissions: true } });
    if (!before) return { errors: { [FORM_ERROR]: msg('E0006') } };
    const data = toData(input);
    await prisma.staffRole.update({ where: { id }, data });
    const oldSet = new Set(normalizePermissions(before.permissions));
    const added = data.permissions.filter((p) => !oldSet.has(p)).map(permissionLabel);
    const removed = [...oldSet].filter((p) => !data.permissions.includes(p)).map(permissionLabel);
    const changes = [
      before.name !== data.name && `名前 ${before.name}→${data.name}`,
      added.length > 0 && `追加：${added.join('、')}`,
      removed.length > 0 && `削除：${removed.join('、')}`,
    ].filter(Boolean);
    await recordAudit(actor, {
      action: 'ROLE_UPDATE',
      targetType: 'role',
      targetId: idText,
      summary: `ロール「${data.name}」を更新${changes.length > 0 ? `（${changes.join(' / ')}）` : ''}`,
    });
  } catch (e) {
    if (isDuplicate(e)) return { errors: { name: msg('E0111') } };
    console.error('[updateRole]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  revalidatePath(adminRoutes.roles());
  redirect(`${adminRoutes.roles()}?msg=I0001`);
}

/** ロールを削除する（運営管理者のみ。アカウントに割り当て中のものは消せない） */
export async function deleteRole(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction({ adminOnly: true });
  if (!/^\d{1,18}$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  try {
    const result = await prisma.$transaction(async (tx): Promise<{ ok: false; error: string } | { ok: true; name: string }> => {
      // 確認と削除の間にアカウントへ割り当てられないよう、行をロックしてから数える
      const locked = await tx.$queryRaw<{ name: string }[]>`SELECT "name" FROM "staff_roles" WHERE "id" = ${id} FOR UPDATE`;
      if (locked.length === 0) return { ok: false, error: msg('E0006') };
      const inUse = await tx.user.count({ where: { staffRoleId: id } });
      if (inUse > 0) return { ok: false, error: msg('E0110', inUse) };
      await tx.staffRole.delete({ where: { id } });
      return { ok: true, name: locked[0].name };
    });
    if (!result.ok) return { errors: { [FORM_ERROR]: result.error } };
    await recordAudit(actor, { action: 'ROLE_DELETE', targetType: 'role', targetId: idText, summary: `ロール「${result.name}」を削除` });
  } catch (e) {
    console.error('[deleteRole]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  revalidatePath(adminRoutes.roles());
  redirect(`${adminRoutes.roles()}?msg=I0002`);
}
