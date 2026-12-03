import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import ScheduleForm from '../ScheduleForm';
import { listMoviesForSelect, listScreens } from '../queries';
import { currentBusinessDate, isDateString, isTimeString } from '../time';

export const metadata: Metadata = { title: '上映スケジュール登録' };

/**
 * 09 上映スケジュール登録。
 * URL の movieId（映画詳細から）、screenId・date・time（空き時間帯から）を初期値にする。なければ空。
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const raw = await searchParams;
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');

  const [movies, screens] = await Promise.all([listMoviesForSelect(), listScreens()]);
  const movieId = movies.some((m) => m.id === one('movieId')) ? one('movieId') : '';
  const screenId = screens.some((s) => s.id === one('screenId') && s.status === 'ACTIVE') ? one('screenId') : '';
  const date = isDateString(one('date')) ? one('date') : '';
  const time = isTimeString(one('time')) && Number(one('time').slice(3)) % 5 === 0 ? one('time') : '';

  return (
    <>
      <PageHeader
        title="上映スケジュール登録"
        crumbs={[{ label: '上映スケジュール', href: adminRoutes.schedules() }, { label: '上映スケジュール登録' }]}
      />
      <ScheduleForm mode="create" movies={movies} screens={screens} today={currentBusinessDate()} initial={{ movieId, screenId, date, time }} />
    </>
  );
}
