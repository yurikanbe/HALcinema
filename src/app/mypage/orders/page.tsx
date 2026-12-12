import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { formatJstMonthDay, formatJstTime } from '@/lib/jstDate';
import { formatYen } from '@/lib/booking/reserveData';
import { backLinkFor, withFrom } from '@/lib/site/backLink';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | フード注文履歴',
};

// 注文の状態の表示名
const ORDER_STATUS_LABEL = {
  PENDING: '準備中',
  READY: '受け取り待ち',
  PICKED_UP: '受け取り済み',
  CANCELLED: '取り消し',
} as const;

/** 館内フードの注文履歴ページ */
export default async function OrderHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; bookingId?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect('/mypage');
  const { from, bookingId } = await searchParams;
  const back = backLinkFor(from, 'mypage', bookingId);

  const orders = await prisma.concessionOrder.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      bookingId: true,
      pickupCode: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      pickupCounter: { select: { name: true, locationLabel: true } },
      booking: {
        select: {
          screening: {
            select: {
              startTime: true,
              movie: { select: { titleJa: true } },
              screen: { select: { conceptName: true } },
            },
          },
        },
      },
      items: {
        orderBy: { id: 'asc' },
        select: { id: true, quantity: true, unitPrice: true, optionLabel: true, product: { select: { nameJa: true } } },
      },
    },
  });

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Food Orders</div>
        <h1 className={shared.pageHeroTitle}>フード注文履歴</h1>
        <p className={shared.pageHeroLead}>館内フードのご注文と受け取り番号を確認できます。</p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <Link href={back.href} className={s.back}>
          ← {back.label}
        </Link>

        {orders.length === 0 ? (
          <div className={s.empty}>
            <p className={s.emptyText}>まだ館内フードのご注文はありません</p>
            <p className={s.emptyHint}>予約履歴の各予約から「館内フードを注文」で注文できます。</p>
            <Link href="/mypage/history" className={s.emptyCta}>
              予約履歴を見る
            </Link>
          </div>
        ) : (
          <ul className={s.list}>
            {orders.map((order) => {
              const screening = order.booking?.screening;
              return (
                <li key={order.id.toString()} className={`${s.card} ${order.status === 'READY' ? s.cardReady : ''}`}>
                  <div className={s.head}>
                    <div>
                      <div className={s.codeLabel}>受け取り番号</div>
                      <div className={s.code}>{order.pickupCode}</div>
                    </div>
                    <span className={`${s.status} ${s[`status${order.status}`] ?? ''}`}>
                      {ORDER_STATUS_LABEL[order.status]}
                    </span>
                  </div>

                  {screening && (
                    <div className={s.screening}>
                      {screening.movie.titleJa}
                      <span className={s.screeningMeta}>
                        {formatJstMonthDay(screening.startTime)} {formatJstTime(screening.startTime)}・
                        {screening.screen.conceptName}
                      </span>
                    </div>
                  )}

                  <ul className={s.items}>
                    {order.items.map((item) => (
                      <li key={item.id.toString()} className={s.item}>
                        <div>
                          {item.product.nameJa}
                          <span className={s.qty}>×{item.quantity}</span>
                          {item.optionLabel && <span className={s.options}>{item.optionLabel}</span>}
                        </div>
                        <span className={s.price}>{formatYen(item.unitPrice * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className={s.foot}>
                    <div className={s.meta}>
                      {formatJstMonthDay(order.createdAt)} {formatJstTime(order.createdAt)} 注文
                      <br />
                      {order.pickupCounter.name}（{order.pickupCounter.locationLabel}）
                    </div>
                    <div className={s.total}>
                      <span className={s.totalLabel}>合計</span>
                      {formatYen(order.totalAmount)}
                    </div>
                  </div>

                  {order.bookingId && (
                    <div className={s.actions}>
                      <Link href={withFrom(`/mypage/history/${order.bookingId.toString()}/ticket`, 'orders')} className={s.actionLink}>
                        電子チケットを見る
                      </Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
