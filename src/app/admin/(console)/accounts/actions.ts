'use server';

import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { createMemberId } from '@/lib/api/authPayload';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { ADMIN_ROLE_LABEL } from '@/lib/admin/constants';
import { ACCOUNT_STATUS_LABEL } from './queries';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import { validateAccount, type AccountInput } from './validation';

/** 入力値を文字列にそろえる */
function sanitize(input: AccountInput): AccountInput {
  /** 文字列以外を空文字にする */
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    name: str(input?.name).trim(),
    email: str(input?.email).trim(),
    role: str(input?.role),
    status: str(input?.status),
    staffRoleId: str(input?.staffRoleId),
    password: str(input?.password),
  };
}

/** メールアドレスはログイン ID として使うので、重複を許さない（E0092） */
async function emailTaken(email: string, exceptId?: string) {
  const found = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  return !!found;
}

/** 割り当てるロールを確かめる（運営管理者はロールを持たない）。見つからなければ undefined */
async function resolveStaffRole(input: AccountInput): Promise<{ id: bigint; name: string } | null | undefined> {
  if (input.role !== 'STAFF') return null;
  const role = await prisma.staffRole.findUnique({ where: { id: BigInt(input.staffRoleId) }, select: { id: true, name: true } });
  return role ?? undefined;
}

/** 権限の表示（運営スタッフはロール名も付ける） */
function roleText(role: string, staffRoleName: string | null | undefined) {
  return role === 'STAFF' && staffRoleName ? `${ADMIN_ROLE_LABEL[role]}（${staffRoleName}）` : ADMIN_ROLE_LABEL[role];
}

/** アカウントを登録する（運営管理者のみ） */
export async function createAccount(rawInput: AccountInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ adminOnly: true });
  const input = sanitize(rawInput);
  const errors = validateAccount(input, true);
  if (Object.keys(errors).length > 0) return { errors };
  if (await emailTaken(input.email)) return { errors: { email: msg('E0092') } };
  const staffRole = await resolveStaffRole(input);
  if (staffRole === undefined) return { errors: { staffRoleId: msg('E0094') } };

  try {
    // 初期パスワードはハッシュ化して保存する
    const passwordHash = await bcrypt.hash(input.password, 10);
    // users.member_id は必須なので、運営アカウントにも採番する（重なったら採番し直す）
    for (let attempt = 0; ; attempt++) {
      try {
        const created = await prisma.user.create({
          data: {
            memberId: createMemberId(),
            name: input.name,
            email: input.email,
            passwordHash,
            role: input.role as 'ADMIN' | 'STAFF',
            status: input.status as 'ACTIVE' | 'SUSPENDED',
            staffRoleId: staffRole?.id ?? null,
          },
          select: { id: true },
        });
        await recordAudit(actor, {
          action: 'ACCOUNT_CREATE',
          targetType: 'account',
          targetId: created.id,
          summary: `${input.name}（${input.email}）を${roleText(input.role, staffRole?.name)}・${ACCOUNT_STATUS_LABEL[input.status as 'ACTIVE' | 'SUSPENDED']}で登録`,
        });
        break;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') || attempt >= 4) throw e;
        if (await emailTaken(input.email)) return { errors: { email: msg('E0092') } };
      }
    }
  } catch (e) {
    console.error('[createAccount]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.accounts());
  redirect(`${adminRoutes.accounts()}?msg=I0001`);
}

/** アカウントを更新する（運営管理者のみ） */
export async function updateAccount(id: string, rawInput: AccountInput): Promise<ActionResult> {
  const me = await requireAdminAction({ adminOnly: true });
  const input = sanitize(rawInput);
  const errors = validateAccount(input, false);
  if (Object.keys(errors).length > 0) return { errors };

  const target = await prisma.user.findFirst({
    where: { id, role: { in: ['ADMIN', 'STAFF'] } },
    select: { id: true, name: true, email: true, role: true, status: true, staffRoleId: true, staffRole: { select: { name: true } } },
  });
  if (!target) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const staffRole = await resolveStaffRole(input);
  if (staffRole === undefined) return { errors: { staffRoleId: msg('E0094') } };

  const roleChanged = input.role !== target.role;
  const staffRoleChanged = (staffRole?.id ?? null) !== target.staffRoleId;
  const suspending = input.status === 'SUSPENDED' && target.status !== 'SUSPENDED';

  // 自分自身の権限変更・停止はできない（E0090）
  if (target.id === me.id) {
    if (roleChanged) return { errors: { role: msg('E0090') } };
    if (staffRoleChanged) return { errors: { staffRoleId: msg('E0090') } };
    if (input.status === 'SUSPENDED') return { errors: { status: msg('E0090') } };
  }
  // 有効な運営管理者が1人になる降格・停止はできない（E0091）
  if (target.role === 'ADMIN' && target.status === 'ACTIVE' && ((roleChanged && input.role !== 'ADMIN') || suspending)) {
    const others = await prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE', id: { not: id } } });
    if (others === 0) return { errors: { [roleChanged ? 'role' : 'status']: msg('E0091') } };
  }
  if (await emailTaken(input.email, id)) return { errors: { email: msg('E0092') } };

  try {
    await prisma.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email,
        role: input.role as 'ADMIN' | 'STAFF',
        status: input.status as 'ACTIVE' | 'SUSPENDED',
        staffRoleId: staffRole?.id ?? null,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { errors: { email: msg('E0092') } };
    console.error('[updateAccount]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  const changes = [
    target.name !== input.name && `名前 ${target.name}→${input.name}`,
    target.email !== input.email && `メール ${target.email}→${input.email}`,
    (roleChanged || staffRoleChanged) && `権限 ${roleText(target.role, target.staffRole?.name)}→${roleText(input.role, staffRole?.name)}`,
    target.status !== input.status && `状態 ${ACCOUNT_STATUS_LABEL[target.status]}→${ACCOUNT_STATUS_LABEL[input.status as 'ACTIVE' | 'SUSPENDED']}`,
  ].filter(Boolean);
  if (changes.length > 0) {
    await recordAudit(me, { action: 'ACCOUNT_UPDATE', targetType: 'account', targetId: id, summary: `${input.name} の${changes.join('、')}` });
  }

  revalidatePath(adminRoutes.accounts());
  redirect(`${adminRoutes.accounts()}?msg=I0001`);
}
