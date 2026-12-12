import { prisma } from '@/lib/prisma';
import { ensureAfterMovieNotifications } from '@/lib/afterMovie/notify';
import { createReminderNotifications } from '@/lib/booking/reminder';

// 画面に渡す通知
export interface NotificationView {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
  bookingId: string | null;
}

/** 会員の通知を新しい順に読む（上映前日・上映終了後の案内は、ここで作る） */
export async function loadNotifications(userId: string, simulateBookingId?: bigint) {
  await Promise.all([
    ensureAfterMovieNotifications({ userId, simulateBookingId }),
    createReminderNotifications({ userId }),
  ]);
  const notifications = await prisma.userNotification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  return {
    unreadCount: notifications.filter((item) => !item.readAt).length,
    notifications: notifications.map(
      (item): NotificationView => ({
        id: item.id.toString(),
        kind: item.kind,
        title: item.title,
        body: item.body,
        href: item.href,
        readAt: item.readAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
        bookingId: item.bookingId?.toString() ?? null,
      }),
    ),
  };
}
