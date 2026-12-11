import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { formatJstMonthDay, formatJstTime } from '@/lib/jstDate';
import { FOOD_ORDER_AFTER_START_MINUTES, foodOrderPhase } from '@/lib/concessionWindow';
import ConcessionOrderPanel from '@/components/after-movie/ConcessionOrderPanel';
import { formatYen } from '@/lib/reserveData';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 館内フード注文',
};

// 注文の状態の表示名
const ORDER_STATUS_LABEL = {
  PENDING: '準備中',
  READY: '受け取り待ち',
  PICKED_UP: '受け取り済み',
  CANCELLED: '取り消し',
} as const;

/** 上映前・上映直後の館内フード注文ページ（電子チケットから開く） */
export default async function FoodOrderPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const session = await auth();
  if (!session?.user) redirect('/mypage');

  const { bookingId } = await params;
  let id: bigint;
  try {
    id = asBigIntId(bookingId, 'bookingId');
  } catch {
    notFound();
  }

  const [booking, orders] = await Promise.all([
    prisma.booking.findFirst({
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
    }),
    prisma.concessionOrder.findMany({
      where: { bookingId: id, userId: session.user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        pickupCode: true,
        status: true,
        totalAmount: true,
        createdAt: true,
        pickupCounter: { select: { name: true, locationLabel: true } },
        items: { select: { quantity: true, product: { select: { nameJa: true } } } },
      },
    }),
  ]);
  if (!booking) notFound();

  const { screening } = booking;
  const phase = foodOrderPhase(screening.startTime, screening.endTime);
  const canOrder = booking.status === 'CONFIRMED' && (phase === 'before' || phase === 'early');

  return (
    <section className={`${shared.section} ${s.section}`}>
      <Link href={`/mypage/history/${bookingId}/ticket`} className={s.back}>
        ← 電子チケットに戻る
      </Link>

      <div className={s.summary}>
        <div className={shared.sectionHint}>Your Screening</div>
        <div className={s.movie}>{screening.movie.titleJa}</div>
        <div className={s.meta}>
          {formatJstMonthDay(screening.startTime)} {formatJstTime(screening.startTime)}〜{formatJstTime(screening.endTime)}
          ・{screening.screen.conceptName}
        </div>
      </div>

      {canOrder && (
        <ConcessionOrderPanel
          bookingId={bookingId}
          fromScreenId={screening.screenId.toString()}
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

      {orders.length > 0 && (
        <div className={s.orders}>
          <h2 className={s.ordersTitle}>この予約の注文</h2>
          <ul className={s.orderList}>
            {orders.map((o) => (
              <li key={o.id.toString()} className={s.order}>
                <div className={s.orderHead}>
                  <span className={s.code}>{o.pickupCode}</span>
                  <span className={s.status}>{ORDER_STATUS_LABEL[o.status]}</span>
                </div>
                <div className={s.orderItems}>{o.items.map((i) => `${i.product.nameJa} ×${i.quantity}`).join('、')}</div>
                <div className={s.orderMeta}>
                  {formatYen(o.totalAmount)}・{o.pickupCounter.name}（{o.pickupCounter.locationLabel}）・
                  {formatJstMonthDay(o.createdAt)} {formatJstTime(o.createdAt)} 注文
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
