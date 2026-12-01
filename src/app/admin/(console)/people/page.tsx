import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';

export const metadata: Metadata = { title: '人物一覧' };

/** 13 人物一覧（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="13"
      title="人物一覧"
      crumbs={[{ label: '人物' }]}
      spec="画面設計書(人物一覧)"
      notes={[
        '初期はふりがな（Creator.nameKana）の五十音順',
        '推し登録数は UserFavorite の件数',
      ]}
    />
  );
}
