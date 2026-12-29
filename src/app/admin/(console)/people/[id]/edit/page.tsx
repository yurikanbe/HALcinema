import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import PersonForm from '../../PersonForm';

export const metadata: Metadata = { title: '人物編集' };

/** 14 人物編集 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'people.manage' });
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const person = await prisma.creator.findUnique({ where: { id: BigInt(id) } });
  if (!person) notFound();

  return (
    <>
      <PageHeader title="人物編集" crumbs={[{ label: '人物', href: adminRoutes.people() }, { label: '人物編集' }]} />
      <PersonForm
        mode="edit"
        personId={id}
        initial={{
          name: person.name,
          kana: person.nameKana ?? '',
          isDirector: person.role === 'DIRECTOR' || person.role === 'BOTH',
          isActor: person.role === 'ACTOR' || person.role === 'BOTH',
          profile: person.profile ?? '',
          photoUrl: person.imageUrl,
        }}
      />
    </>
  );
}
