import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  claimed: 1,
  announcement: { id: BigInt(7), title: '年末のお知らせ', body: '本文', target: 'ALL', targetCreatorId: null, targetMovieId: null, sendInApp: true, sendEmail: true },
  users: [] as { id: string; email: string; name: string; notificationSetting: { campaignNotify: boolean } | null }[],
  notifications: 0,
  recipientCount: -1,
}));
const queue = vi.hoisted(() => ({ enqueued: [] as { to: string; text: string; category: string; refId?: string | null }[], kicked: 0 }));

vi.mock('@/lib/prisma', () => {
  const tx = {
    memberAnnouncement: {
      updateMany: async () => ({ count: db.claimed }),
      findUniqueOrThrow: async () => db.announcement,
      update: async ({ data }: { data: { recipientCount: number } }) => {
        db.recipientCount = data.recipientCount;
      },
    },
    user: { findMany: async () => db.users },
    userNotification: {
      createMany: async ({ data }: { data: unknown[] }) => {
        db.notifications += data.length;
      },
    },
  };
  return { prisma: { $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});
vi.mock('@/lib/mail/queue', () => ({
  enqueueMails: async (mails: typeof queue.enqueued) => {
    queue.enqueued.push(...mails);
    return mails.length;
  },
  kickMailQueue: async () => {
    queue.kicked += 1;
  },
}));

import { deliverAnnouncement } from '@/app/admin/(console)/news/delivery';

/** テスト用の会員 */
function member(i: number, campaignNotify: boolean | null = true) {
  return { id: `u${i}`, email: `m${i}@example.com`, name: `会員${i}`, notificationSetting: campaignNotify === null ? null : { campaignNotify } };
}

// お知らせの配信
describe('deliverAnnouncement', () => {
  beforeEach(() => {
    db.claimed = 1;
    db.announcement = { ...db.announcement, sendInApp: true, sendEmail: true };
    db.users = [member(1), member(2, false), member(3, null)];
    db.notifications = 0;
    queue.enqueued = [];
    queue.kicked = 0;
  });

  it('全員にアプリ内通知を作り、メールを受け取る会員のぶんだけ送信待ちに積む', async () => {
    expect(await deliverAnnouncement(BigInt(7))).toBe(3);
    expect(db.notifications).toBe(3);
    expect(db.recipientCount).toBe(3);
    expect(queue.enqueued.map((m) => m.to)).toEqual(['m1@example.com', 'm3@example.com']);
    expect(queue.enqueued[0]).toMatchObject({ category: 'announcement', refId: '7', text: '会員1 様\n\n本文' });
    expect(queue.kicked).toBe(1);
  });

  it('会員が何人いても、その場では送らず送信待ちに積むだけにする', async () => {
    db.users = Array.from({ length: 5000 }, (_, i) => member(i));
    expect(await deliverAnnouncement(BigInt(7))).toBe(5000);
    expect(queue.enqueued).toHaveLength(5000);
    expect(queue.kicked).toBe(1);
  });

  it('メールを送らない配信では送信待ちに積まない', async () => {
    db.announcement = { ...db.announcement, sendEmail: false };
    await deliverAnnouncement(BigInt(7));
    expect(queue.enqueued).toHaveLength(0);
    expect(queue.kicked).toBe(0);
  });

  it('配信済み（ほかの処理が先に配信した）なら何もしない', async () => {
    db.claimed = 0;
    expect(await deliverAnnouncement(BigInt(7))).toBeNull();
    expect(queue.enqueued).toHaveLength(0);
  });
});
