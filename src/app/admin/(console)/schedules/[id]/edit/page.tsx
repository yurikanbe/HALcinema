import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '上映スケジュール編集' };

/** 10 上映スケジュール編集（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="10"
      title="上映スケジュール編集"
      crumbs={[{ label: '上映スケジュール', href: adminRoutes.schedules() }, { label: '上映スケジュール編集' }]}
      spec="画面設計書(上映スケジュール編集)"
      notes={[
        '予約済みの座席がある枠は変更不可（I0036）、中止だけできる（W0037→I0038）',
        '中止は Screening.status = CANCELLED、cancelledAt を記録。予約は返金して会員に通知',
      ]}
    />
  );
}
