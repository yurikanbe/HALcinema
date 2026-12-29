import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RoleForm from '../../RoleForm';
import { getRole } from '../../queries';

export const metadata: Metadata = { title: 'ロール編集' };

/** 33 ロール編集（運営管理者のみ） */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ adminOnly: true });
  const { id } = await params;
  const role = await getRole(id);
  if (!role) notFound();
  return (
    <>
      <PageHeader title="ロール編集" crumbs={[{ label: 'ロール', href: adminRoutes.roles() }, { label: role.name }]} />
      <RoleForm
        mode="edit"
        roleId={role.id}
        accountCount={role.accountCount}
        initial={{ name: role.name, description: role.description, permissions: role.permissions }}
      />
    </>
  );
}
