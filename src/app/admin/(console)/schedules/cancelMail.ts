import { formatDateTime } from '@/lib/admin/dates';
import type { QueuedMail } from '@/lib/mail/queue';

/** 上映中止のメール（送信待ちに積む文面と、メールで知らせられない予約） */

export interface CancelTarget {
  id: bigint;
  title: string;
  startTime: Date;
  screenName: string;
}

// 中止で返金した予約（メールの宛先）
export interface RefundedBooking {
  userId: string | null;
  email: string | null;
  name: string | null;
  bookingNumber: string;
  target: CancelTarget;
}

/** 上映中止のメールを作る（メールアドレスのない予約は作らない） */
export function buildCancelMails(refunded: readonly RefundedBooking[]): QueuedMail[] {
  return refunded.flatMap((b) => {
    if (!b.email) return [];
    return [
      {
        to: b.email,
        subject: '【HAL CINEMA】上映中止のお知らせ',
        text: [
          `${b.name ?? 'お客様'} 様`,
          '',
          `ご予約いただいていた下記の上映は、都合により中止となりました。`,
          `ご予約は全額返金いたします。ご迷惑をおかけし申し訳ありません。`,
          '',
          `予約番号：${b.bookingNumber}`,
          `作品：${b.target.title}`,
          `日時：${formatDateTime(b.target.startTime)}`,
          `スクリーン：${b.target.screenName}`,
        ].join('\n'),
        category: 'screening_cancel' as const,
        refId: b.target.id.toString(),
        label: b.bookingNumber,
      },
    ];
  });
}

/** メールでもアプリ内通知でも知らせられない予約（メールアドレスのないゲスト予約）の予約番号 */
export function unreachableBookingNumbers(refunded: readonly RefundedBooking[]): string[] {
  return refunded.filter((b) => !b.email && !b.userId).map((b) => b.bookingNumber);
}
