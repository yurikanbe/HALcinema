import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'アカウント登録・編集' };

/** 23 アカウント登録・編集（未実装：担当者が置き換える） */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  return (
    <ComingSoon
      no="23"
      title="アカウント登録・編集"
      crumbs={[{ label: 'アカウント', href: adminRoutes.accounts() }, { label: 'アカウント編集' }]}
      spec="画面設計書(アカウント登録・編集)"
      notes={[]}
    />
  );
}
