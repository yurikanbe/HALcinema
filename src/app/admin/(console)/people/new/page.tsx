import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import PersonForm from '../PersonForm';

export const metadata: Metadata = { title: '人物登録' };

/** 14 人物登録 */
export default async function Page() {
  await requireAdminPage({ permission: 'people.manage' });
  return (
    <>
      <PageHeader title="人物登録" crumbs={[{ label: '人物', href: adminRoutes.people() }, { label: '人物登録' }]} />
      <PersonForm mode="create" initial={{ name: '', kana: '', isDirector: false, isActor: false, profile: '', photoUrl: null }} />
    </>
  );
}
