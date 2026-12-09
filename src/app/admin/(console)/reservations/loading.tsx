import { AdminPageSk, SearchSk, TableSk } from '@/components/admin/Skeletons';

/** 19 予約一覧の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="予約一覧" crumbs={['売上', '予約一覧']}>
      <SearchSk
        fields={[
          ['キーワード', 200],
          ['上映日（開始）', 150],
          ['上映日（終了）', 150],
          ['作品', 180],
          ['状態', 110],
        ]}
      />
      <TableSk
        count
        pager
        rows={10}
        columns={[
          { label: '予約番号', widths: ['92px'] },
          { label: '予約日時', widths: ['112px'] },
          { label: '会員名', widths: ['72px', '88px', '56px'] },
          { label: '作品名', widths: ['140px', '96px', '120px'] },
          { label: '上映日時', widths: ['112px'] },
          { label: 'スクリーン', widths: ['64px'] },
          { label: '座席', widths: ['48px', '72px'] },
          { label: '金額', kind: 'num' },
          { label: '予約状態', kind: 'badge' },
        ]}
      />
    </AdminPageSk>
  );
}
