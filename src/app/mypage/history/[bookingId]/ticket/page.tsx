import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { toJsonSafe } from '@/lib/api/response';
import { asBigIntId } from '@/lib/api/bookingPayload';
import type { BookingView } from '@/lib/booking/bookingTypes';
import TicketCard from '@/components/mypage/TicketCard';
import { buildTicketCode } from '@/lib/booking/ticketCode';
import { buildTicketQr } from '@/lib/booking/ticketQr';
import { backLinkFor, withFrom } from '@/lib/site/backLink';
import { canOrderFoodForScreening, FOOD_ORDER_AFTER_START_MINUTES } from '@/lib/concession/window';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 電子チケット',
};

/** 電子チケットページ */
export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ from?: string; bookingId?: string }>;
}) {
  const { bookingId } = await params;
  const { from, bookingId: fromBookingId } = await searchParams;
  const session = await auth();
  if (!session?.user) {
    redirect('/mypage');
  }

  let bookingIdBigInt: bigint;
  try {
    bookingIdBigInt = asBigIntId(bookingId, 'bookingId');
  } catch {
    notFound();
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingIdBigInt, userId: session.user.id },
    include: {
      screening: {
        include: {
          movie: true,
          screen: { include: { theater: true } },
        },
      },
      bookingSeats: { include: { seat: true, ticketType: true } },
      payments: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!booking) {
    notFound();
  }

  const back = backLinkFor(from, 'history', fromBookingId);
  const canOrderFood =
    booking.status === 'CONFIRMED' && canOrderFoodForScreening(booking.screening.startTime, booking.screening.endTime);

  return (
    <section className={`${shared.section} ${s.section}`}>
      <div className={s.back}>
        <Link href={back.href} className={s.backLink}>
          ← {back.label}
        </Link>
      </div>
      <div className={s.heading}>
        <div className={shared.sectionHint}>E-Ticket</div>
        <h1 className={s.headingTitle}>電子チケット</h1>
      </div>

      <TicketCard
        booking={toJsonSafe(booking) as unknown as BookingView}
        ticketQr={booking.status === 'CONFIRMED' ? buildTicketQr(buildTicketCode(booking.bookingNumber)) : null}
        foodHref={canOrderFood ? withFrom(`/mypage/history/${bookingId}/food`, 'ticket', bookingId) : undefined}
      />

      {canOrderFood && (
        <p className={s.foodNote}>館内フードは上映開始{FOOD_ORDER_AFTER_START_MINUTES}分後まで注文でき、スクリーン入り口前で受け取れます。</p>
      )}
    </section>
  );
}
