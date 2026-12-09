import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { requireAdminPage } from '@/lib/admin/session';
import Dashboard from '../_dashboard/Dashboard';

export const metadata: Metadata = { title: 'ダッシュボード' };

/** 03 ダッシュボード */
export default async function DashboardPage() {
  const user = await requireAdminPage();
  return (
    <>
      <PageHeader title="ダッシュボード" crumbs={[{ label: 'ダッシュボード' }]} />
      <Dashboard role={user.role} />
    </>
  );
}
