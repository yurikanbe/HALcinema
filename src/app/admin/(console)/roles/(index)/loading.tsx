import { AdminPageSk, TableSk } from '@/components/admin/Skeletons';

/** 32 ロール一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="ロール一覧" crumbs={['アカウント', 'ロール']} actions={1}>
      <TableSk
        rows={4}
        columns={[
          { label: 'ロール名', widths: ['112px', '88px'] },
          { label: '説明', widths: ['70%', '55%'] },
          { label: '権限', kind: 'num' },
          { label: 'アカウント数', kind: 'num' },
        ]}
      />
    </AdminPageSk>
  );
}
