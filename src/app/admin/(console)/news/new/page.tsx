import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: 'お知らせ作成・編集' };

/** 18 お知らせ作成・編集（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="18"
      title="お知らせ作成・編集"
      crumbs={[{ label: 'お知らせ', href: adminRoutes.news() }, { label: 'お知らせ作成' }]}
      spec="画面設計書(お知らせ作成・編集)"
      notes={[
        '配信するとアプリ内通知（UserNotification に announcementId を付けて作成）と、メール（src/lib/admin/mailer.ts）',
        '予約配信は status = SCHEDULED、scheduledAt',
      ]}
    />
  );
}
