import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { jstDateString, jstTimeString } from '../../schedules/time';
import SiteNewsForm from '../SiteNewsForm';

export const metadata: Metadata = { title: 'サイトのお知らせ作成' };

/** 26 サイトのお知らせ作成・編集（新規。公開日時は今の時刻を入れておく） */
export default async function Page() {
  await requireAdminPage({ permission: 'siteNews.manage' });
  const now = new Date();
  return (
    <>
      <PageHeader
        title="サイトのお知らせ作成"
        crumbs={[{ label: 'サイトのお知らせ', href: adminRoutes.siteNews() }, { label: '作成' }]}
      />
      <SiteNewsForm
        mode="create"
        initial={{
          title: '',
          category: 'ANNOUNCEMENT',
          body: '',
          visibility: 'draft',
          publishedAt: `${jstDateString(now)}T${jstTimeString(now)}`,
          featured: false,
        }}
      />
    </>
  );
}
