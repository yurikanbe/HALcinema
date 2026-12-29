import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import FacilityForm from '../FacilityForm';
import { listScreenOptions } from '../queries';

export const metadata: Metadata = { title: '設備登録' };

/** 30 設備登録 */
export default async function Page() {
  await requireAdminPage({ permission: 'facilities.edit' });
  const screens = await listScreenOptions();
  return (
    <>
      <PageHeader title="設備登録" crumbs={[{ label: '設備', href: adminRoutes.facilities() }, { label: '設備登録' }]} />
      <FacilityForm
        mode="create"
        screens={screens}
        initial={{
          name: '',
          category: '',
          screenId: '',
          location: '',
          manufacturer: '',
          modelNumber: '',
          status: 'OPERATIONAL',
          installedOn: '',
          inspectionIntervalDays: '',
          lastInspectedOn: '',
          note: '',
        }}
      />
    </>
  );
}
