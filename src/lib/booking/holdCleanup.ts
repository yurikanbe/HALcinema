import { prisma } from '@/lib/prisma';

export interface HoldCleanupResult {
  /** 期限切れにした仮予約 */
  expiredBookings: number;
  /** 解除した座席の仮押さえ */
  releasedLocks: number;
}

/** 期限切れの仮予約と座席の仮押さえを片づける（何度呼んでも同じ結果になる） */
export async function cleanUpExpiredHolds(now: Date = new Date()): Promise<HoldCleanupResult> {
  // 決済の期限を過ぎた仮予約は、決済の画面と同じく期限切れにして席を放す
  const expiredBookings = await prisma.$transaction(async (tx) => {
    const targets = await tx.booking.findMany({
      where: { status: 'PENDING', paymentStatus: { not: 'COMPLETED' }, expiresAt: { lt: now } },
      select: { id: true },
      take: 500,
    });
    if (targets.length === 0) return 0;
    const ids = targets.map((b) => b.id);
    // 同時に決済されたものは条件に合わず残る
    const updated = await tx.booking.updateMany({
      where: { id: { in: ids }, status: 'PENDING', paymentStatus: { not: 'COMPLETED' } },
      data: { status: 'EXPIRED', paymentStatus: 'FAILED' },
    });
    await tx.screeningSeatLock.deleteMany({
      where: { bookingId: { in: ids }, status: 'HELD', booking: { status: 'EXPIRED' } },
    });
    return updated.count;
  });

  // 予約に結びつかない仮押さえも含め、期限を過ぎたものを解除する
  const released = await prisma.screeningSeatLock.deleteMany({
    where: { status: 'HELD', expiresAt: { lt: now } },
  });
  return { expiredBookings, releasedLocks: released.count };
}
