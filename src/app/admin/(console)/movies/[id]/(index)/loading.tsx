import { Bone } from '@/components/ui/Skeleton';
import styles from '../../movies.module.css';
import { AdminPageSk, DlSk, TableSk } from '@/components/admin/Skeletons';

/** 05 映画詳細の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="映画詳細" crumbs={['映画管理', null]} actions={3}>
      <div className="adm-stack">
        <section className={`adm-panel ${styles.detail}`}>
          <Bone w="100%" r={2} style={{ aspectRatio: '2 / 3' }} />
          <DlSk
            terms={['作品名', '公開状態', 'ジャンル', '上映時間', '公開日', '年齢区分', '監督', '出演者', 'あらすじ', '予告編']}
            long={['あらすじ']}
          />
        </section>
        <section>
          <h2 className="adm-section-title">今後の上映予定</h2>
          <TableSk rows={4} columns={['日時', 'スクリーン', { label: '予約済み座席数', kind: 'num' }]} />
        </section>
      </div>
    </AdminPageSk>
  );
}
