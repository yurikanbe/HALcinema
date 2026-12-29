import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ADMIN_ROLES, ADMIN_ROLE_LABEL } from './constants';
import { isAllowed, permissionsFor, type AccessRule, type Permission } from './permissions';

export interface AdminUser {
  id: string;
  name: string;
  role: 'ADMIN' | 'STAFF';
  /** 画面に出す権限の名前（運営スタッフはロール名） */
  roleLabel: string;
  permissions: Permission[];
}

/** ログイン中の運営ユーザー（1リクエストにつき1回だけ問い合わせる。ロールの変更はすぐに効く） */
export const getAdminUser = cache(async (): Promise<AdminUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, role: true, status: true, staffRole: { select: { name: true, permissions: true } } },
  });
  if (!user || user.status !== 'ACTIVE' || !ADMIN_ROLES.includes(user.role)) return null;
  const role = user.role as AdminUser['role'];
  return {
    id: user.id,
    name: user.name,
    role,
    roleLabel: role === 'STAFF' && user.staffRole ? user.staffRole.name : ADMIN_ROLE_LABEL[role],
    permissions: permissionsFor(role, user.staffRole?.permissions),
  };
});

/** 画面用：未ログインなら管理者ログインへ。権限がなければダッシュボードで E0010 を出す */
export async function requireAdminPage(rule: AccessRule = {}): Promise<AdminUser> {
  const user = await getAdminUser();
  if (!user) redirect('/admin/login');
  if (!isAllowed(user, rule)) redirect('/admin?msg=E0010');
  return user;
}

/** サーバーアクション・API 用：権限がなければ例外 */
export async function requireAdminAction(rule: AccessRule = {}): Promise<AdminUser> {
  const user = await getAdminUser();
  if (!user) throw new Error('UNAUTHORIZED');
  if (!isAllowed(user, rule)) throw new Error('FORBIDDEN');
  return user;
}
