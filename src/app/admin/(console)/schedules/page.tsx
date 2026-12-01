import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';

export const metadata: Metadata = { title: '上映スケジュール一覧' };

/** 08 上映スケジュール一覧（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="08"
      title="上映スケジュール一覧"
      crumbs={[{ label: '上映スケジュール' }]}
      spec="画面設計書(上映スケジュール一覧)"
      notes={[
        'スクリーンのタブ＋週カレンダー（9:00〜25:00、30分刻み）',
        '上映枠→上映スケジュール編集、空き時間帯→adminRoutes.scheduleNew({ screenId, date, time })',
      ]}
    />
  );
}
