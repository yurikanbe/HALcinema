import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '人物登録・編集' };

/** 14 人物登録・編集（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="14"
      title="人物登録・編集"
      crumbs={[{ label: '人物', href: adminRoutes.people() }, { label: '人物編集' }]}
      spec="画面設計書(人物登録・編集)"
      notes={[
        '映画にひも付いた人物は削除不可（E0052）。推し登録があれば W0053 を追記して確認',
      ]}
    />
  );
}
