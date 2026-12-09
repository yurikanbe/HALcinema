import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ADMIN_ROLES } from './constants';

export interface AdminUser {
  id: string;
  name: string;
  role: 'ADMIN' | 'STAFF';
}

/**
 * ログイン中の運営ユーザー（運営管理者・運営スタッフ以外は null）。
 * レイアウトと画面の両方から呼ばれるため、1リクエスト内では1回だけ DB に問い合わせる。
 */
export const getAdminUser = cache(async (): Promise<AdminUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, role: true } });
  if (!user || !ADMIN_ROLES.includes(user.role)) return null;
  return { id: user.id, name: user.name, role: user.role as AdminUser['role'] };
});

/** 画面用：未ログインなら管理者ログインへ */
export async function requireAdminPage(options: { adminOnly?: boolean } = {}): Promise<AdminUser> {
  const user = await getAdminUser();
  if (!user) redirect('/admin/login');
  // 権限のない画面はダッシュボードへ遷移して E0010 を表示する
  if (options.adminOnly && user.role !== 'ADMIN') redirect('/admin?msg=E0010');
  return user;
}

/** サーバーアクション用：権限がなければ例外 */
export async function requireAdminAction(options: { adminOnly?: boolean } = {}): Promise<AdminUser> {
  const user = await getAdminUser();
  if (!user) throw new Error('UNAUTHORIZED');
  if (options.adminOnly && user.role !== 'ADMIN') throw new Error('FORBIDDEN');
  return user;
}
