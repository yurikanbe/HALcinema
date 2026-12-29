import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import ScheduleForm from '../../ScheduleForm';
import { listMoviesForSelect, listScreens } from '../../queries';
import { currentBusinessDate, jstDateString, jstTimeString } from '../../time';

export const metadata: Metadata = { title: '上映スケジュール編集' };

/** 10 上映スケジュール編集 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'schedules.edit' });
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const screening = await prisma.screening.findUnique({ where: { id: BigInt(id) } });
  if (!screening) notFound();

  const [movies, screens, reservedSeats, reservedBookingCount] = await Promise.all([
    listMoviesForSelect(),
    listScreens(),
    prisma.bookingSeat.count({ where: { screeningId: screening.id, booking: { status: 'CONFIRMED' } } }),
    prisma.booking.count({ where: { screeningId: screening.id, status: 'CONFIRMED' } }),
  ]);

  return (
    <>
      <PageHeader
        title="上映スケジュール編集"
        crumbs={[{ label: '上映スケジュール', href: adminRoutes.schedules() }, { label: '上映スケジュール編集' }]}
      />
      <ScheduleForm
        mode="edit"
        screeningId={id}
        movies={movies}
        screens={screens}
        today={currentBusinessDate()}
        reservedSeats={reservedSeats}
        reservedBookingCount={reservedBookingCount}
        cancelled={screening.status === 'CANCELLED'}
        initial={{
          movieId: screening.movieId.toString(),
          screenId: screening.screenId.toString(),
          date: jstDateString(screening.startTime),
          time: jstTimeString(screening.startTime),
        }}
      />
    </>
  );
}
