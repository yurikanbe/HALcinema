import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import AccountForm from '../AccountForm';
import { listRoleOptions } from '../../roles/queries';

export const metadata: Metadata = { title: 'アカウント登録' };

/** 23 アカウント登録（運営管理者のみ）。状態の初期値は「有効」。ロールは強い権限を付けてしまわないよう、初期値なしで必ず選ばせる */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  const roles = await listRoleOptions();
  return (
    <>
      <PageHeader title="アカウント登録" crumbs={[{ label: 'アカウント', href: adminRoutes.accounts() }, { label: 'アカウント登録' }]} />
      <AccountForm mode="create" roles={roles} initial={{ name: '', email: '', role: 'STAFF', status: 'ACTIVE', staffRoleId: '', password: '' }} />
    </>
  );
}
