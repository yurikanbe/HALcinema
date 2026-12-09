import { AdminPageSk, TableSk } from '@/components/admin/Skeletons';

/** 11 スクリーン一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="スクリーン一覧" crumbs={['スクリーン']}>
      <TableSk
        count
        rows={8}
        columns={[
          { label: 'スクリーン名', widths: ['72px', '64px'] },
          { label: '種類', widths: ['96px', '120px', '84px'] },
          { label: '座席数', kind: 'num' },
          { label: '視点プレビュー', widths: ['48px'] },
          { label: '状態', kind: 'badge' },
        ]}
      />
    </AdminPageSk>
  );
}
