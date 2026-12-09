import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 09 上映スケジュール登録の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="上映スケジュール登録" crumbs={['上映スケジュール', '上映スケジュール登録']}>
      <FormSk columns={2} fields={[
          { label: '映画' },
          { label: '映画プレビュー' },
          { label: 'スクリーン' },
          { label: '上映日' },
          { label: '開始時刻' },
          { label: '終了時刻' },
        ]} />
    </AdminPageSk>
  );
}
