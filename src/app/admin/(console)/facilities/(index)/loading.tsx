import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 29 設備一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="設備一覧" crumbs={['設備']} actions={1}>
      <SearchSk
        fields={[
          ['キーワード', 200],
          ['場所', 120],
          ['種類', 110],
          ['状態', 110],
          ['点検期限', 110],
        ]}
      />
      <TableSk
        rows={8}
        columns={[
          { label: '設備名', widths: ['70%', '55%'] },
          { label: '種類', widths: ['56px'] },
          { label: '場所', widths: ['90px', '72px'] },
          { label: '型番', widths: ['80px'] },
          { label: '次の点検日', widths: ['88px'] },
          { label: '状態', kind: 'badge' },
        ]}
      />
    </AdminPageSk>
  );
}
