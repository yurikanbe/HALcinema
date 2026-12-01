import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'スクリーン一覧' };

/** 11 スクリーン一覧（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="11"
      title="スクリーン一覧"
      crumbs={[{ label: 'スクリーン' }]}
      spec="画面設計書(スクリーン一覧)"
      notes={[
        '運営管理者のみ（このページは requireAdminPage({ adminOnly: true }) 済み）',
        '行クリック→スクリーン編集',
      ]}
    />
  );
}
