import { KpisSk, TableSk } from '@/components/admin/Skeletons';
import { Bone, repeat } from '@/components/ui/Skeleton';

/** KPI の領域（運営スタッフには「今月の売上」は出ないが、読み込み中は4つ並べておく） */
export function KpiAreaSk() {
  return <KpisSk labels={['本日の上映回数', '本日の予約数', '今月の売上', '今月の新規会員数']} />;
}

/** 本日の上映の表 */
export function TodayShowsSk() {
  return (
    <TableSk
      rows={5}
      columns={[
        { label: '開始時刻', widths: ['40px'] },
        { label: '作品名', widths: ['78%', '60%', '88%'] },
        { label: 'スクリーン', widths: ['64px', '56px'] },
        { label: '予約率', kind: 'num' },
      ]}
    />
  );
}

/** 要対応（2つのグループ。件数と中身を骨組みにする） */
export function TodosSk() {
  return (
    <div className="adm-stack" style={{ gap: 14 }} aria-hidden="true">
      {['公開日間近で上映枠が未登録の映画', '配信待ちのお知らせ'].map((label) => (
        <div key={label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>{label}</span>
            <Bone w={28} h={12} style={{ marginTop: 4 }} />
          </div>
          <div style={{ display: 'grid', gap: 8, margin: '10px 0 0 18px' }}>
            {repeat(2, (i) => (
              <Bone key={i} w={i === 0 ? '72%' : '54%'} h={11} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** ダッシュボード全体（画面遷移中） */
export function DashboardSk() {
  return (
    <div className="adm-stack">
      <section>
        <KpiAreaSk />
      </section>
      <div className="adm-two-col">
        <section>
          <h2 className="adm-section-title">本日の上映</h2>
          <TodayShowsSk />
          <div className="adm-actions" style={{ marginTop: 16 }} aria-hidden="true">
            <Bone w={104} h={38} r={2} />
            <Bone w={96} h={38} r={2} />
            <Bone w={120} h={38} r={2} />
          </div>
        </section>
        <section className="adm-card">
          <h2 className="adm-section-title">要対応</h2>
          <TodosSk />
        </section>
      </div>
    </div>
  );
}
