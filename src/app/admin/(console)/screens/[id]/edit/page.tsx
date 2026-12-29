import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import ScreenForm from '../../ScreenForm';
import { screenTypeLabel } from '../../validation';

export const metadata: Metadata = { title: 'スクリーン編集' };

/** 12 スクリーン編集（権限が必要） */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'screens.manage' });
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const screen = await prisma.screen.findUnique({
    where: { id: BigInt(id) },
    include: { previewAreas: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
  });
  if (!screen) notFound();

  return (
    <>
      <PageHeader title="スクリーン編集" crumbs={[{ label: 'スクリーン', href: adminRoutes.screens() }, { label: 'スクリーン編集' }]} />
      <ScreenForm
        screenId={id}
        info={{ name: screen.conceptName, typeLabel: screenTypeLabel(screen.conceptName), seatCount: screen.seatCount }}
        initialStatus={screen.status}
        initialAreas={screen.previewAreas.map((a) => ({ name: a.name, url: a.imageUrl }))}
      />
    </>
  );
}
