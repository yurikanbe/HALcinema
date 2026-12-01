import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: '予約一覧' };

/** 20 予約一覧（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="20"
      title="予約一覧"
      crumbs={[{ label: '売上', href: adminRoutes.sales() }, { label: '予約一覧' }]}
      spec="画面設計書(予約一覧)"
      notes={[
        '売上サマリーから来たときは ?movieId=&from=&to= で絞り込む',
        '会員名リンク→会員詳細',
      ]}
    />
  );
}
