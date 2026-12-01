import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: '売上サマリー' };

/** 19 売上サマリー（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="19"
      title="売上サマリー"
      crumbs={[{ label: '売上' }]}
      spec="画面設計書(売上サマリー)"
      notes={[
        '作品別売上の行→adminRoutes.reservations({ movieId, from, to })',
        '座席交換の追加料金・キャッシュバックは SeatMoveRequest（fee / cashbackAmount）',
      ]}
    />
  );
}
