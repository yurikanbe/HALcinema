import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 人物登録の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="人物登録" crumbs={['人物', '人物登録']}>
      <FormSk columns={2} fields={[
          { label: '名前' },
          { label: 'ふりがな' },
          { label: '区分', span: 'all', kind: 'choices', choices: 2 },
          { label: '写真', span: 'all', kind: 'image' },
          { label: '紹介文', span: 'all', kind: 'textarea' },
        ]} />
    </AdminPageSk>
  );
}
