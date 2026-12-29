import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import AccountForm from '../../AccountForm';
import { getAccount } from '../../queries';
import { listRoleOptions } from '../../../roles/queries';

export const metadata: Metadata = { title: 'アカウント編集' };

/** 23 アカウント編集（運営管理者のみ）。パスワードを忘れた場合は、本人が「パスワード再設定」から再設定する */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ adminOnly: true });
  const { id } = await params;
  const [account, roles] = await Promise.all([getAccount(id), listRoleOptions()]);
  if (!account) notFound();

  return (
    <>
      <PageHeader title="アカウント編集" crumbs={[{ label: 'アカウント', href: adminRoutes.accounts() }, { label: 'アカウント編集' }]} />
      <AccountForm
        mode="edit"
        accountId={account.id}
        roles={roles}
        initial={{
          name: account.name,
          email: account.email,
          role: account.role,
          status: account.status,
          staffRoleId: account.staffRoleId?.toString() ?? '',
          password: '',
        }}
      />
    </>
  );
}
