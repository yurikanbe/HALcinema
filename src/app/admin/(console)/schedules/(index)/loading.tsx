import ScheduleCalendarSk from '../ScheduleCalendarSkeleton';
import { AdminPageSk } from '@/components/admin/Skeletons';

/** 08 上映スケジュール一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="上映スケジュール" crumbs={['上映スケジュール']} actions={1}>
      <ScheduleCalendarSk />
    </AdminPageSk>
  );
}
