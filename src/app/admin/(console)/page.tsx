import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import Dashboard from './Dashboard';

export const metadata: Metadata = { title: 'ダッシュボード' };

/** 03 ダッシュボード */
export default function DashboardPage() {
  return (
    <>
      <PageHeader title="ダッシュボード" crumbs={[{ label: 'ダッシュボード' }]} />
      <Dashboard />
    </>
  );
}
