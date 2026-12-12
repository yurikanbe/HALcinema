import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { formatJstTime } from '@/lib/jstDate';
import { formatYen } from '@/lib/booking/reserveData';
import { withFrom } from '@/lib/site/backLink';
import s from './ConcessionOrderPanel.module.css';

// 注文の状態の表示名
const ORDER_STATUS_LABEL = {
  PENDING: '準備中',
  READY: '受け取り待ち',
  PICKED_UP: '受け取り済み',
  CANCELLED: '取り消し',
} as const;

/** この予約で注文したフードの一覧（受け取り番号つき。from は注文履歴からの戻り先） */
export default async function ConcessionOrderList({
  bookingId,
  userId,
  from,
}: {
  bookingId: bigint;
  userId: string;
  from: 'food' | 'after';
}) {
  const orders = await prisma.concessionOrder.findMany({
    where: { bookingId, userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      pickupCode: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      pickupCounter: { select: { name: true, locationLabel: true } },
      items: { select: { id: true, quantity: true, optionLabel: true, product: { select: { nameJa: true } } } },
    },
  });
  if (orders.length === 0) return null;

  return (
    <section className={s.history}>
      <div className={s.historyHeadRow}>
        <h2 className={s.historyTitle}>この予約の注文</h2>
        <Link href={withFrom('/mypage/orders', from, bookingId.toString())} className={s.historyAllLink}>
          すべての注文履歴 →
        </Link>
      </div>
      <ul className={s.historyList}>
        {orders.map((o) => (
          <li key={o.id.toString()} className={`${s.historyItem} ${o.status === 'READY' ? s.historyReady : ''}`}>
            <div className={s.historyHead}>
              <span className={s.historyCode}>{o.pickupCode}</span>
              <span className={`${s.historyStatus} ${s[`status${o.status}`] ?? ''}`}>{ORDER_STATUS_LABEL[o.status]}</span>
            </div>
            <ul className={s.historyItems}>
              {o.items.map((i) => (
                <li key={i.id.toString()}>
                  {i.product.nameJa} ×{i.quantity}
                  {i.optionLabel && <span className={s.historyOptions}>{i.optionLabel}</span>}
                </li>
              ))}
            </ul>
            <div className={s.historyMeta}>
              {o.pickupCounter.name}（{o.pickupCounter.locationLabel}）・{formatJstTime(o.createdAt)} 注文・
              {formatYen(o.totalAmount)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
