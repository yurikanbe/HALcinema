import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 人物一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="人物一覧" crumbs={['人物']} actions={1}>
      <SearchSk
        buttons={1}
        fields={[
          ['キーワード', 220],
          ['区分', 120],
        ]}
      />
      <TableSk
        rows={8}
        columns={[
          { label: '写真', kind: 'round' },
          { label: '名前', widths: ['96px', '128px', '84px'] },
          { label: 'ふりがな', widths: ['120px', '150px', '104px'] },
          { label: '区分', widths: ['36px', '48px'] },
          { label: '関連作品数', kind: 'num' },
          { label: '推し登録数', kind: 'num' },
        ]}
      />
    </AdminPageSk>
  );
}
