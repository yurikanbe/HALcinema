import { Bone } from '@/components/ui/Skeleton';
import { AdminPageSk, KpisSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 20 売上サマリーの読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="売上サマリー" crumbs={['売上']} actions={1}>
      <SearchSk
        fields={[
          ['開始日', 150],
          ['終了日', 150],
        ]}
        buttons={4}
      />
      <div className="adm-stack">
        <KpisSk labels={['総売上', '予約件数', '座席交換の追加料金', 'キャッシュバック', '差引']} />
        <section>
          <h2 className="adm-section-title">日別売上</h2>
          <div className="adm-panel" aria-hidden="true" style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 220 }}>
            {[46, 62, 38, 74, 58, 88, 66, 52, 80, 44, 70, 92, 60, 54].map((h, i) => (
              <Bone key={i} w="100%" h={`${h}%`} r="3px 3px 0 0" style={{ flex: 1 }} />
            ))}
          </div>
        </section>
        <section>
          <h2 className="adm-section-title">作品別売上（上位10本）</h2>
          <TableSk
            rows={5}
            columns={[{ label: '順位', widths: ['16px'] }, '作品名', { label: '予約件数', kind: 'num' }, { label: '売上', kind: 'num' }]}
          />
        </section>
        <section>
          <h2 className="adm-section-title">スクリーン種類別売上</h2>
          <TableSk
            rows={3}
            columns={['種類', { label: '予約件数', kind: 'num' }, { label: '売上', kind: 'num' }, { label: '売上の割合', kind: 'num' }]}
          />
        </section>
      </div>
    </AdminPageSk>
  );
}
