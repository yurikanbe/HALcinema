import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';

export const metadata: Metadata = { title: 'お知らせ一覧' };

/** 17 お知らせ一覧（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="17"
      title="お知らせ一覧"
      crumbs={[{ label: 'お知らせ' }]}
      spec="画面設計書(お知らせ一覧)"
      notes={[
        'お知らせは MemberAnnouncement（予約サイトのお知らせ記事 News とは別）',
        '状態タブ：すべて／下書き／予約配信／配信済み',
      ]}
    />
  );
}
