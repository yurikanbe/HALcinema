import { AdminPageSk, TableSk } from '@/components/admin/Skeletons';

/** サイトのお知らせ一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="サイトのお知らせ" crumbs={['お知らせ', 'サイトのお知らせ']} actions={1}>
      <TableSk
        rows={8}
        columns={[
          { label: 'タイトル', widths: ['86%', '64%', '74%'] },
          { label: '種類', widths: ['72px'] },
          { label: '公開日時', widths: ['112px'] },
          { label: '状態', kind: 'badge' },
          { label: 'バナー', widths: ['32px'] },
        ]}
      />
    </AdminPageSk>
  );
}
