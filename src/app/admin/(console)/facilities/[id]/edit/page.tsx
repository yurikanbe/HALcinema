import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { toDateInputValue } from '@/lib/admin/dates';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import FacilityForm from '../../FacilityForm';
import { getFacility, listScreenOptions } from '../../queries';

export const metadata: Metadata = { title: '設備編集' };

/** 30 設備編集 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'facilities.edit' });
  const { id } = await params;
  const [facility, screens] = await Promise.all([getFacility(id), listScreenOptions()]);
  if (!facility) notFound();
  return (
    <>
      <PageHeader
        title="設備編集"
        crumbs={[{ label: '設備', href: adminRoutes.facilities() }, { label: facility.name, href: adminRoutes.facilityDetail(id) }, { label: '編集' }]}
      />
      <FacilityForm
        mode="edit"
        facilityId={id}
        screens={screens}
        initial={{
          name: facility.name,
          category: facility.category,
          screenId: facility.screenId?.toString() ?? '',
          location: facility.location ?? '',
          manufacturer: facility.manufacturer ?? '',
          modelNumber: facility.modelNumber ?? '',
          status: facility.status,
          installedOn: toDateInputValue(facility.installedOn),
          inspectionIntervalDays: facility.inspectionIntervalDays?.toString() ?? '',
          lastInspectedOn: toDateInputValue(facility.lastInspectedOn),
          note: facility.note ?? '',
        }}
      />
    </>
  );
}
