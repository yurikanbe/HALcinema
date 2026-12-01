import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: '料金設定' };

/** 21 料金設定（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="21"
      title="料金設定"
      crumbs={[{ label: '料金設定' }]}
      spec="画面設計書(料金設定)"
      notes={[
        'PriceSetting（id = 1 の1行）を更新する。保存前に W0082',
        'キャンセル→ダッシュボード',
      ]}
    />
  );
}
