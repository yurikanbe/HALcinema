import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: '会員一覧' };

/** 15 会員一覧（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="15"
      title="会員一覧"
      crumbs={[{ label: '会員' }]}
      spec="画面設計書(会員一覧)"
      notes={[
        '会員は User.role = MEMBER。利用状態は User.status',
      ]}
    />
  );
}
