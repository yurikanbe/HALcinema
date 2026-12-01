import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'スクリーン編集' };

/** 12 スクリーン編集（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="12"
      title="スクリーン編集"
      crumbs={[{ label: 'スクリーン', href: adminRoutes.screens() }, { label: 'スクリーン編集' }]}
      spec="画面設計書(スクリーン編集)"
      notes={[
        '状態は Screen.status（ACTIVE＝稼働中／SUSPENDED＝停止）。今後の上映枠があれば停止不可（E0042）',
        '視点プレビューは ScreenPreviewArea（最大10件）',
      ]}
    />
  );
}
