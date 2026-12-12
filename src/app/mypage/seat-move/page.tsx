import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { toJsonSafe } from '@/lib/api/response';
import type { BookingView } from '@/lib/booking/bookingTypes';
import SeatMoveFlow from '@/components/seat-move/SeatMoveFlow';
import { backLinkFor } from '@/lib/site/backLink';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 座席交換リクエスト',
};

/** 座席交換リクエストのページ */
export default async function SeatMovePage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string; from?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect('/mypage');
  }

  const { bookingId, from } = await searchParams;
  const back = backLinkFor(from, 'mypage', bookingId);

  const bookings = await prisma.booking.findMany({
    where: {
      userId: session.user.id,
      status: 'CONFIRMED',
      screening: { startTime: { gt: new Date() } },
    },
    orderBy: { screening: { startTime: 'asc' } },
    include: {
      screening: {
        include: {
          movie: true,
          screen: { include: { theater: true } },
        },
      },
      bookingSeats: { include: { seat: true, ticketType: true } },
      payments: { orderBy: { createdAt: 'desc' } },
      targetedSeatMoves: {
        where: { status: 'PENDING' },
        include: {
          targetBookingSeat: { include: { seat: true } },
          requesterBookingSeat: { include: { seat: true } },
        },
        orderBy: { requestedAt: 'desc' },
      },
    },
  });

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Seat Transfer</div>
        <h1 className={shared.pageHeroTitle}>座席交換リクエスト</h1>
        <p className={shared.pageHeroLead}>あなたの席に届いた交換のお願いを確認できます。上映開始30分前まで応答できます。</p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <Link href={back.href} className={s.back}>
          ← {back.label}
        </Link>
        <SeatMoveFlow
          bookings={toJsonSafe(bookings) as unknown as BookingView[]}
          initialBookingId={bookingId}
        />
      </section>
    </>
  );
}
