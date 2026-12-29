import type { AccountStatus, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = { ACTIVE: '有効', SUSPENDED: '停止' };

export interface AccountRow {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'STAFF';
  /** 運営スタッフのロール名 */
  staffRoleName: string | null;
  status: AccountStatus;
  lastLoginAt: Date | null;
}

/** アカウント（運営管理者・運営スタッフ）を名前順で検索する */
export async function searchAccounts(q: { keyword: string; role: '' | 'ADMIN' | 'STAFF'; status: '' | AccountStatus }): Promise<AccountRow[]> {
  const roles: UserRole[] = q.role ? [q.role] : ['ADMIN', 'STAFF'];
  const rows = await prisma.user.findMany({
    where: {
      role: { in: roles },
      ...(q.status ? { status: q.status } : {}),
      ...(q.keyword
        ? { OR: [{ name: { contains: q.keyword, mode: 'insensitive' } }, { email: { contains: q.keyword, mode: 'insensitive' } }] }
        : {}),
    },
    select: { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true, staffRole: { select: { name: true } } },
  });
  return rows
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role as 'ADMIN' | 'STAFF',
      staffRoleName: u.staffRole?.name ?? null,
      status: u.status,
      lastLoginAt: u.lastLoginAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
}

/** 編集するアカウントを取得する */
export async function getAccount(id: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  return prisma.user.findFirst({
    where: { id, role: { in: ['ADMIN', 'STAFF'] } },
    select: { id: true, name: true, email: true, role: true, status: true, staffRoleId: true },
  });
}
