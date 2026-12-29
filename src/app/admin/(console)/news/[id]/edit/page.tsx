import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { listMoviesForSelect } from '../../../schedules/queries';
import AnnouncementForm from '../../AnnouncementForm';
import { deliverDueAnnouncements } from '../../delivery';
import { getAnnouncement, listCreatorsForSelect } from '../../queries';

export const metadata: Metadata = { title: 'お知らせ編集' };

/** 18 お知らせ編集。配信済み、または配信時刻を過ぎた予約配信は閲覧のみ */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'announcements.manage' });
  const { id } = await params;
  // 時刻が来た予約配信は、先に配信してから開く
  await deliverDueAnnouncements().catch((e) => console.error('[news] 予約配信の実行に失敗しました', e));
  const [announcement, movies, creators] = await Promise.all([getAnnouncement(id), listMoviesForSelect(), listCreatorsForSelect()]);
  if (!announcement) notFound();

  return (
    <>
      <PageHeader title="お知らせ編集" crumbs={[{ label: 'お知らせ', href: adminRoutes.news() }, { label: 'お知らせ編集' }]} />
      <AnnouncementForm
        announcementId={announcement.id}
        status={announcement.status}
        readOnly={announcement.readOnly}
        sentInfo={{ sentAt: announcement.sentAt?.toISOString() ?? null, recipientCount: announcement.recipientCount }}
        movies={movies.map((m) => ({ id: m.id, title: m.title }))}
        creators={creators}
        initial={announcement.input}
      />
    </>
  );
}
