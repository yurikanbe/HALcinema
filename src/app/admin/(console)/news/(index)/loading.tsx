import { AdminPageSk, TableSk } from '@/components/admin/Skeletons';

/** 17 お知らせ一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="お知らせ一覧" crumbs={['お知らせ']} actions={1}>
      <nav className="adm-actions" style={{ marginBottom: 14 }} aria-hidden="true">
        {['すべて', '下書き', '予約配信', '配信済み'].map((label) => (
          <span key={label} className="adm-btn" style={{ pointerEvents: 'none', opacity: 0.6 }}>
            {label}
          </span>
        ))}
      </nav>
      <TableSk
        rows={8}
        columns={[
          { label: 'タイトル', widths: ['86%', '64%', '74%'] },
          { label: '配信対象', widths: ['72px', '96px'] },
          { label: '配信日時', widths: ['112px'] },
          { label: '状態', kind: 'badge' },
          { label: 'メール', widths: ['88px'] },
          { label: '作成者', widths: ['64px', '80px'] },
        ]}
      />
    </AdminPageSk>
  );
}
