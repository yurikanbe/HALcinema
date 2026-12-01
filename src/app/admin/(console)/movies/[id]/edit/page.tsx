import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '映画編集' };

/** 06 映画編集（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="06"
      title="映画編集"
      crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: '映画編集' }]}
      spec="画面設計書(映画編集)"
      notes={[
        '映画登録と同じフォームを使う',
        '保存・キャンセル→映画詳細、削除→映画一覧（?msg=I0002）',
      ]}
    />
  );
}
