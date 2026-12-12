import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 操作履歴の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="操作履歴" crumbs={['操作履歴']}>
      <SearchSk
        fields={[
          ['操作', 140],
          ['操作日（開始）', 150],
          ['操作日（終了）', 150],
        ]}
      />
      <TableSk
        count
        pager
        rows={10}
        columns={[
          { label: '日時', widths: ['112px'] },
          { label: '操作した人', widths: ['96px'] },
          { label: '操作', kind: 'badge' },
          { label: '内容', widths: ['320px', '260px', '200px'] },
        ]}
      />
    </AdminPageSk>
  );
}
