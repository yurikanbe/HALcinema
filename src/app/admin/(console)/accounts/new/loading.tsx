import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 23 アカウント登録の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="アカウント登録" crumbs={['アカウント', 'アカウント登録']}>
      <FormSk columns={2} fields={[
          { label: '名前' },
          { label: 'メールアドレス' },
          { label: '権限', kind: 'choices', choices: 2 },
          { label: '状態', kind: 'choices', choices: 2 },
          { label: '初期パスワード' },
        ]} />
    </AdminPageSk>
  );
}
