import { Bone, repeat } from '@/components/ui/Skeleton';
import { AdminPageSk, DlSk, TableSk } from '@/components/admin/Skeletons';

/** 16 会員詳細の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="会員詳細" crumbs={['会員', null]} actions={2}>
      <div className="adm-stack">
        <section className="adm-panel">
          <DlSk terms={['会員ID', '名前', 'メールアドレス', '登録日', '最終ログイン日時', '利用状態']} />
        </section>
        <section>
          <h2 className="adm-section-title">推し登録</h2>
          <div className="adm-chips" aria-hidden="true">
            {repeat(3, (i) => (
              <Bone key={i} w={[72, 96, 64][i]} h={26} shape="pill" />
            ))}
          </div>
        </section>
        <section>
          <h2 className="adm-section-title">予約履歴</h2>
          <TableSk
            rows={4}
            columns={['予約日', '作品名', '上映日時', 'スクリーン', '座席', { label: '金額', kind: 'num' }, { label: '予約状態', kind: 'badge' }]}
          />
        </section>
        <section>
          <h2 className="adm-section-title">座席交換履歴</h2>
          <TableSk rows={2} columns={['交換日時', '役割', '交換前 → 交換後', { label: '交換金額', kind: 'num' }]} />
        </section>
      </div>
    </AdminPageSk>
  );
}
