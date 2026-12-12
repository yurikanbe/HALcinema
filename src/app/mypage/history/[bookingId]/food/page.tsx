import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { formatJstMonthDay, formatJstTime } from '@/lib/jstDate';
import { FOOD_ORDER_AFTER_START_MINUTES, foodOrderPhase } from '@/lib/concession/window';
import ConcessionOrderPanel from '@/components/after-movie/ConcessionOrderPanel';
import ConcessionOrderList from '@/components/after-movie/ConcessionOrderList';
import { loadConcessionProducts, loadPickupCounters } from '@/lib/concession/catalog';
import { backLinkFor } from '@/lib/site/backLink';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 館内フード注文',
};

/** 上映前・上映直後の館内フード注文ページ（電子チケットや予約履歴から開く） */
export default async function FoodOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/mypage');

  const { bookingId } = await params;
  const { from } = await searchParams;
  let id: bigint;
  try {
    id = asBigIntId(bookingId, 'bookingId');
  } catch {
    notFound();
  }

  const booking = await prisma.booking.findFirst({
    where: { id, userId: session.user.id },
    select: {
      status: true,
      screening: {
        select: {
          startTime: true,
          endTime: true,
          screenId: true,
          movie: { select: { titleJa: true } },
          screen: { select: { conceptName: true } },
        },
      },
    },
  });
  if (!booking) notFound();

  const { screening } = booking;
  const phase = foodOrderPhase(screening.startTime, screening.endTime);
  const canOrder = booking.status === 'CONFIRMED' && (phase === 'before' || phase === 'early');
  const [products, counters] = canOrder
    ? await Promise.all([loadConcessionProducts(), loadPickupCounters(screening.screenId)])
    : [[], []];

  const back = backLinkFor(from, 'ticket', bookingId);

  return (
    <section className={`${shared.section} ${s.section}`}>
      <Link href={back.href} className={s.back}>
        ← {back.label}
      </Link>

      <div className={s.summary}>
        <div className={s.summaryLabel}>ご予約の上映</div>
        <div className={s.movie}>{screening.movie.titleJa}</div>
        <div className={s.meta}>
          {formatJstMonthDay(screening.startTime)} {formatJstTime(screening.startTime)}〜{formatJstTime(screening.endTime)}
          ・{screening.screen.conceptName}
        </div>
      </div>

      {canOrder && (
        <ConcessionOrderPanel
          bookingId={bookingId}
          products={products}
          counters={counters}
          from="food"
          lead={
            <>
              上映前に注文して、入場前にスクリーン入り口前の<strong>受取カウンター</strong>で受け取れます。
              注文は上映開始{FOOD_ORDER_AFTER_START_MINUTES}分後まで受け付けます。
            </>
          }
        />
      )}
      {booking.status !== 'CONFIRMED' && <p className={s.notice}>決済が済んだ予約だけ注文できます。</p>}
      {booking.status === 'CONFIRMED' && phase === 'closed' && (
        <p className={s.notice}>
          上映中の注文は、上映開始{FOOD_ORDER_AFTER_START_MINUTES}分後で締め切りました。上映終了後は鑑賞後のご案内から注文できます。
        </p>
      )}
      {booking.status === 'CONFIRMED' && phase === 'after' && (
        <p className={s.notice}>
          上映は終了しました。
          <Link href={`/mypage/history/${bookingId}/after`} className={s.link}>
            鑑賞後のご案内
          </Link>
          から、2本目のご案内と館内フードの注文ができます。
        </p>
      )}

      <ConcessionOrderList bookingId={id} userId={session.user.id} from="food" />
    </section>
  );
}
