import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 04 映画一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="映画一覧" crumbs={['映画管理']} actions={1}>
      <SearchSk
        fields={[
          ['キーワード', 220],
          ['ジャンル', 140],
          ['公開状態', 120],
          ['上映状況', 120],
        ]}
      />
      <TableSk
        count
        pager
        rows={6}
        columns={[
          { label: 'ポスター', kind: 'thumb' },
          { label: '作品名', widths: ['82%', '64%', '90%', '58%'] },
          '監督',
          { label: '上映時間（分）', kind: 'num' },
          { label: '公開日', widths: ['72px'] },
          { label: '年齢区分', widths: ['36px', '28px'] },
          { label: '状態', kind: 'badge' },
          { label: '編集', widths: ['16px'] },
        ]}
      />
    </AdminPageSk>
  );
}
