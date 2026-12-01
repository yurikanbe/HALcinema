import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'アカウント一覧' };

/** 22 アカウント一覧（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="22"
      title="アカウント一覧"
      crumbs={[{ label: 'アカウント' }]}
      spec="画面設計書(アカウント一覧)"
      notes={[
        '運営アカウントは User.role が ADMIN / STAFF のもの',
      ]}
    />
  );
}
