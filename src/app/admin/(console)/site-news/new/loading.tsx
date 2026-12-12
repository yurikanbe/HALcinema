import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** サイトのお知らせ作成の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="サイトのお知らせ作成" crumbs={['サイトのお知らせ', '作成']}>
      <FormSk
        columns={2}
        danger={false}
        fields={[
          { label: 'タイトル', span: 'all' },
          { label: '種類', span: 'all', kind: 'choices', choices: 3 },
          { label: '本文', span: 'all', kind: 'textarea' },
          { label: '公開状態', kind: 'choices', choices: 2 },
          { label: '公開日時' },
          { label: 'バナー', span: 'all', kind: 'choices', choices: 1 },
        ]}
      />
    </AdminPageSk>
  );
}
