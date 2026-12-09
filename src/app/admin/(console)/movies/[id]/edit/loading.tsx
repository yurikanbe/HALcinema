import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 07 映画編集の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="映画編集" crumbs={['映画管理', null, '映画編集']}>
      <FormSk
        danger
        fields={[
          { label: '作品名', span: '2' },
          { label: '年齢区分', kind: 'choices', choices: 4 },
          { label: 'ジャンル', span: 'all', kind: 'choices', choices: 8 },
          { label: '上映時間（分）' },
          { label: '公開日' },
          { label: '公開状態', kind: 'choices', choices: 2 },
          { label: 'ポスター画像', span: 'all', kind: 'image' },
          { label: '監督', span: '2', kind: 'picker' },
          { label: '出演者', span: 'all', kind: 'picker' },
          { label: 'あらすじ', span: 'all', kind: 'textarea' },
          { label: '予告編URL', span: 'all' },
        ]}
      />
    </AdminPageSk>
  );
}
