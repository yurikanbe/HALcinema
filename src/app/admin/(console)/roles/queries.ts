import { prisma } from '@/lib/prisma';
import { normalizePermissions, type Permission } from '@/lib/admin/permissions';

export interface RoleRow {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  accountCount: number;
}

/** ロールの一覧（名前順。割り当てているアカウント数つき） */
export async function listRoles(): Promise<RoleRow[]> {
  const rows = await prisma.staffRole.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, description: true, permissions: true, _count: { select: { users: true } } },
  });
  return rows.map((r) => ({
    id: r.id.toString(),
    name: r.name,
    description: r.description ?? '',
    permissions: normalizePermissions(r.permissions),
    accountCount: r._count.users,
  }));
}

/** アカウントのフォームで選ぶロール */
export async function listRoleOptions(): Promise<{ id: string; name: string }[]> {
  const rows = await prisma.staffRole.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } });
  return rows.map((r) => ({ id: r.id.toString(), name: r.name }));
}

/** 編集するロールを取得する */
export async function getRole(idText: string) {
  if (!/^\d{1,18}$/.test(idText)) return null;
  const role = await prisma.staffRole.findUnique({
    where: { id: BigInt(idText) },
    select: { id: true, name: true, description: true, permissions: true, _count: { select: { users: true } } },
  });
  if (!role) return null;
  return {
    id: role.id.toString(),
    name: role.name,
    description: role.description ?? '',
    permissions: normalizePermissions(role.permissions),
    accountCount: role._count.users,
  };
}
