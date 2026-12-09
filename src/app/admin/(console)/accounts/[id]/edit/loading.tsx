import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 23 アカウント編集の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="アカウント編集" crumbs={['アカウント', 'アカウント編集']}>
      <FormSk columns={2} fields={[
          { label: '名前' },
          { label: 'メールアドレス' },
          { label: '権限', kind: 'choices', choices: 2 },
          { label: '状態', kind: 'choices', choices: 2 },
        ]} />
    </AdminPageSk>
  );
}
