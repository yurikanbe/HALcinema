import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: '会員詳細' };

/** 16 会員詳細（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="16"
      title="会員詳細"
      crumbs={[{ label: '会員', href: adminRoutes.members() }, { label: '会員詳細' }]}
      spec="画面設計書(会員詳細)"
      notes={[
        '利用停止は User.status = SUSPENDED、suspendedReason（200文字）、suspendedAt',
        '停止中の会員は予約サイトにログインできない（src/lib/auth.ts 対応済み）',
      ]}
    />
  );
}
