import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import AccountForm from '../AccountForm';

export const metadata: Metadata = { title: 'アカウント登録' };

/** 23 アカウント登録（運営管理者のみ）。状態の初期値は「有効」 */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <>
      <PageHeader title="アカウント登録" crumbs={[{ label: 'アカウント', href: adminRoutes.accounts() }, { label: 'アカウント登録' }]} />
      <AccountForm mode="create" initial={{ name: '', email: '', role: 'STAFF', status: 'ACTIVE', password: '' }} />
    </>
  );
}
