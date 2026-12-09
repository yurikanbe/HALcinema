import { Bone } from '@/components/ui/Skeleton';
import { PRICE_FIELDS } from './validation';
import { AdminPageSk, FormSk } from '@/components/admin/Skeletons';

/** 21 料金設定の読み込み中 */
export default function Loading() {
  return (
    <AdminPageSk title="料金設定" crumbs={['料金設定']}>
      <Bone w={280} h={12} style={{ marginBottom: 14 }} />
      <FormSk columns={2} fields={PRICE_FIELDS.map(({ label }) => ({ label }))} />
    </AdminPageSk>
  );
}
