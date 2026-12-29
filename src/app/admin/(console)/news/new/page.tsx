import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { listMoviesForSelect } from '../../schedules/queries';
import AnnouncementForm from '../AnnouncementForm';
import { listCreatorsForSelect } from '../queries';

export const metadata: Metadata = { title: 'お知らせ作成' };

/** 18 お知らせ作成 */
export default async function Page() {
  await requireAdminPage({ permission: 'announcements.manage' });
  const [movies, creators] = await Promise.all([listMoviesForSelect(), listCreatorsForSelect()]);
  return (
    <>
      <PageHeader title="お知らせ作成" crumbs={[{ label: 'お知らせ', href: adminRoutes.news() }, { label: 'お知らせ作成' }]} />
      <AnnouncementForm
        readOnly={false}
        movies={movies.map((m) => ({ id: m.id, title: m.title }))}
        creators={creators}
        initial={{
          title: '',
          body: '',
          relatedMovieId: '',
          target: 'ALL_MEMBERS',
          targetCreatorId: '',
          targetMovieId: '',
          sendInApp: true,
          sendEmail: true,
          timing: 'now',
          scheduledAt: '',
        }}
      />
    </>
  );
}
