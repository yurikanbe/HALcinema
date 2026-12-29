import { beforeEach, describe, expect, it, vi } from 'vitest';

const start = new Date('2026-12-30T10:00:00Z');
const db = vi.hoisted(() => ({
  entries: [] as Record<string, unknown>[],
  notified: new Set<bigint>(),
  notifications: 0,
  seats: 100,
  locks: 100,
}));
const queue = vi.hoisted(() => ({ enqueued: [] as Record<string, unknown>[], kicked: 0 }));

vi.mock('@/lib/prisma', () => {
  const screening = {
    id: BigInt(42),
    screenId: BigInt(1),
    startTime: new Date('2026-12-30T10:00:00Z'),
    format: 'TWO_D',
    movie: { slug: 'test-movie', titleJa: '作品' },
    screen: { screenNumber: 1, conceptName: 'Starry 1', theater: { name: 'Starry Theater' } },
  };
  const tx = {
    screeningWaitlist: {
      updateMany: async ({ where }: { where: { id: bigint } }) => {
        if (db.notified.has(where.id)) return { count: 0 };
        db.notified.add(where.id);
        return { count: 1 };
      },
    },
    userNotification: {
      create: async () => {
        db.notifications += 1;
      },
    },
  };
  return {
    prisma: {
      screening: {
        findMany: async ({ select }: { select: Record<string, boolean> }) => (select.screenId ? [{ id: screening.id, screenId: screening.screenId }] : [{ id: screening.id }]),
        findUnique: async () => screening,
      },
      seat: { groupBy: async () => [{ screenId: BigInt(1), _count: { _all: db.seats } }] },
      screeningSeatLock: { groupBy: async () => [{ screeningId: BigInt(42), _count: { _all: db.locks } }] },
      screeningWaitlist: { findMany: async () => db.entries.filter((e) => !db.notified.has(e.id as bigint)) },
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  };
});
vi.mock('@/lib/mail/queue', () => ({
  enqueueMails: async (mails: Record<string, unknown>[]) => {
    queue.enqueued.push(...mails);
    return mails.length;
  },
  kickMailQueue: async () => {
    queue.kicked += 1;
  },
}));

import { notifyWaitlist } from '@/lib/booking/waitlist';

/** テスト用の空き待ちの会員 */
function entry(i: number, emailEnabled = true) {
  return { id: BigInt(i), userId: `u${i}`, user: { id: `u${i}`, name: `会員${i}`, email: `m${i}@example.com`, notificationSetting: { emailEnabled } } };
}

// 空き待ちへの空席のお知らせ
describe('notifyWaitlist', () => {
  const now = new Date('2026-12-29T10:00:00Z');

  beforeEach(() => {
    db.entries = [entry(1), entry(2, false)];
    db.notified = new Set();
    db.notifications = 0;
    db.seats = 100;
    db.locks = 99;
    queue.enqueued = [];
    queue.kicked = 0;
  });

  it('空席が出たら全員に通知し、メールを受け取る会員のぶんだけ、上映開始を期限にして積む', async () => {
    expect(await notifyWaitlist({ now })).toBe(2);
    expect(db.notifications).toBe(2);
    expect(queue.enqueued).toHaveLength(1);
    expect(queue.enqueued[0]).toMatchObject({ to: 'm1@example.com', category: 'waitlist', refId: '42', expiresAt: start });
    expect(queue.kicked).toBe(1);
  });

  it('同じ会員には1回だけ知らせる', async () => {
    await notifyWaitlist({ now });
    expect(await notifyWaitlist({ now })).toBe(0);
    expect(queue.enqueued).toHaveLength(1);
  });

  it('空席がなければ知らせない', async () => {
    db.locks = 100;
    expect(await notifyWaitlist({ now })).toBe(0);
    expect(queue.enqueued).toHaveLength(0);
  });

  it('kick: false なら積むだけで、送り始めない', async () => {
    await notifyWaitlist({ now, kick: false });
    expect(queue.enqueued).toHaveLength(1);
    expect(queue.kicked).toBe(0);
  });
});
