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
      crumbs={[{ label: '人物', href: adminRoutes.people() }, { label: '人物登録' }]}
      spec="画面設計書(人物登録・編集)"
      notes={[
        '入力チェックは validatePerson、写真は3MBまで（PHOTO_MAX_BYTES）',
        '保存・キャンセル→人物一覧',
      ]}
    />
  );
}
