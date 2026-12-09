import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 15 会員一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="会員一覧" crumbs={['会員']}>
      <SearchSk
        fields={[
          ['キーワード', 220],
          ['利用状態', 120],
          ['登録期間（開始）', 150],
          ['登録期間（終了）', 150],
        ]}
      />
      <TableSk
        count
        pager
        rows={10}
        columns={[
          { label: '会員ID', widths: ['84px'] },
          { label: '名前', widths: ['88px', '112px', '72px'] },
          { label: 'メールアドレス', widths: ['180px', '150px', '200px'] },
          { label: '登録日', widths: ['76px'] },
          { label: '予約件数', kind: 'num' },
          { label: '推し登録数', kind: 'num' },
          { label: '状態', kind: 'badge' },
        ]}
      />
    </AdminPageSk>
  );
}
