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
      crumbs={[{ label: 'お知らせ', href: adminRoutes.news() }, { label: 'お知らせ編集' }]}
      spec="画面設計書(お知らせ作成・編集)"
      notes={[
        '配信済みは閲覧のみ',
      ]}
    />
  );
}
