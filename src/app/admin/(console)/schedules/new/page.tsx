import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '上映スケジュール登録' };

/** 09 上映スケジュール登録（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="09"
      title="上映スケジュール登録"
      crumbs={[{ label: '上映スケジュール', href: adminRoutes.schedules() }, { label: '上映スケジュール登録' }]}
      spec="画面設計書(上映スケジュール登録)"
      notes={[
        '?movieId= / ?screenId=&date=&time= を初期値にする',
        '重なり判定は前後15分の入れ替え時間を含める。まとめて登録は1件でも重なれば全件登録しない（E0034）',
        '停止中のスクリーン（Screen.status = SUSPENDED）は選べないようにする',
      ]}
    />
  );
}
