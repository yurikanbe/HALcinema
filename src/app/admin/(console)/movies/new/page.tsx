import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '映画登録' };

/** 05 映画登録（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="05"
      title="映画登録"
      crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: '映画登録' }]}
      spec="画面設計書(映画登録)"
      notes={[
        '入力チェックは src/lib/admin/validation.ts の validateMovie を使う',
        '画像は ImagePicker と saveImage（src/lib/admin/uploads.ts）',
        '保存→映画詳細（?msg=I0001）、キャンセル→映画一覧（入力途中は W0007）',
      ]}
    />
  );
}
