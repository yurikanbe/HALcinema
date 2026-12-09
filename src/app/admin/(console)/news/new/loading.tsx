import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 18 お知らせ作成の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="お知らせ作成" crumbs={['お知らせ', 'お知らせ作成']}>
      <FormSk columns={2} fields={[
          { label: 'タイトル', span: 'all' },
          { label: '本文', span: 'all', kind: 'textarea' },
          { label: '関連映画', span: 'all' },
          { label: '配信対象', span: 'all', kind: 'choices', choices: 3 },
          { label: '配信手段', span: 'all', kind: 'choices', choices: 2 },
          { label: '配信タイミング', span: 'all', kind: 'choices', choices: 2 },
        ]} />
    </AdminPageSk>
  );
}
