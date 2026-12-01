import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';

export const metadata: Metadata = { title: '映画一覧' };

/** 04 映画一覧（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="04"
      title="映画一覧"
      crumbs={[{ label: '映画管理' }]}
      spec="画面設計書(映画一覧)"
      notes={[
        '検索条件はURLに保持する。初期は公開日の新しい順・1ページ20件（MOVIE_PAGE_SIZE）',
        '行クリック→映画詳細、編集アイコン→映画編集、新規登録→映画登録',
      ]}
    />
  );
}
