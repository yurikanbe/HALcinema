import type { Metadata } from 'next';
import ComingSoon from '@/components/admin/ComingSoon';
import { adminRoutes } from '@/lib/admin/routes';

export const metadata: Metadata = { title: '映画詳細' };

/** 07 映画詳細（未実装：担当者が置き換える） */
export default function Page() {
  return (
    <ComingSoon
      no="07"
      title="映画詳細"
      crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: '映画詳細' }]}
      spec="画面設計書(映画詳細)"
      notes={[
        '公開状態トグル（予約済みの上映があれば W0023）',
        '上映を登録→adminRoutes.scheduleNew({ movieId })',
        '上映枠があれば削除不可（E0022）',
      ]}
    />
  );
}
