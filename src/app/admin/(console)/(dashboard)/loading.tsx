import { DashboardSk } from '../_dashboard/DashboardSkeleton';
import { AdminPageSk } from '@/components/admin/Skeletons';

/** 03 ダッシュボードの読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="ダッシュボード" crumbs={['ダッシュボード']}>
      <DashboardSk />
    </AdminPageSk>
  );
}
