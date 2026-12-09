import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 22 アカウント一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="アカウント一覧" crumbs={['アカウント']} actions={1}>
      <SearchSk
        buttons={1}
        fields={[
          ['キーワード', 220],
          ['権限', 120],
          ['状態', 110],
        ]}
      />
      <TableSk
        rows={6}
        columns={[
          { label: '名前', widths: ['88px', '112px'] },
          { label: 'メールアドレス', widths: ['200px', '170px'] },
          { label: '権限', kind: 'badge' },
          { label: '状態', kind: 'badge' },
          { label: '最終ログイン日時', widths: ['120px'] },
        ]}
      />
    </AdminPageSk>
  );
}
