import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RoleForm from '../RoleForm';

export const metadata: Metadata = { title: 'ロール登録' };

/** 33 ロール登録（運営管理者のみ） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <>
      <PageHeader title="ロール登録" crumbs={[{ label: 'ロール', href: adminRoutes.roles() }, { label: 'ロール登録' }]} />
      <RoleForm mode="create" initial={{ name: '', description: '', permissions: [] }} />
    </>
  );
}
