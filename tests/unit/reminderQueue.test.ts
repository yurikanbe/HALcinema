import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ bookings: [] as Record<string, unknown>[], claimed: new Set<bigint>(), failClaimFor: null as bigint | null }));
const queue = vi.hoisted(() => ({ enqueued: [] as { to: string; category: string; refId?: string | null; label?: string | null; expiresAt?: Date | null }[], kicked: 0 }));

vi.mock('@/lib/prisma', () => {
  const tx = {
    booking: {
      updateMany: async ({ where }: { where: { id: bigint } }) => {
        if (db.failClaimFor === where.id) throw new Error('DB down');
        if (db.claimed.has(where.id)) return { count: 0 };
        db.claimed.add(where.id);
        return { count: 1 };
      },
    },
  };
  return { prisma: { booking: { findMany: async () => db.bookings }, $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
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

import { sendReminderMails } from '@/lib/booking/reminder';

/** 日本時間の19時（リマインドを送る時間帯） */
const evening = new Date('2026-12-29T10:00:00Z');

/** テスト用の予約 */
function booking(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id: BigInt(id),
    userId: `u${id}`,
    guestEmail: null,
    guestName: null,
    bookingNumber: `B-${id}`,
    user: { email: `m${id}@example.com`, name: `会員${id}` },
    screening: { startTime: new Date('2026-12-30T03:00:00Z'), movie: { titleJa: '作品' }, screen: { conceptName: 'Starry 1', theater: { name: 'Starry Theater' } } },
    bookingSeats: [{ seat: { rowLabel: 'F', seatNumber: 10 } }],
    ...overrides,
  };
}

// 前日のリマインドメール（送信待ちに積む）
describe('sendReminderMails', () => {
  beforeEach(() => {
    db.bookings = [];
    db.claimed = new Set();
    db.failClaimFor = null;
    queue.enqueued = [];
    queue.kicked = 0;
  });

  it('送った印を付けた予約だけを送信待ちに積み、最後に送信を始める', async () => {
    db.bookings = [booking(1), booking(2, { userId: null, user: null, guestEmail: 'g@example.com', guestName: 'ゲスト' })];
    expect(await sendReminderMails({ now: evening })).toBe(2);
    expect(queue.enqueued.map((m) => m.to)).toEqual(['m1@example.com', 'g@example.com']);
    expect(queue.enqueued[0]).toMatchObject({ category: 'reminder', refId: '1', label: 'B-1', expiresAt: new Date('2026-12-30T03:00:00Z') });
    expect(queue.kicked).toBe(1);
  });

  it('同時に動いた別の処理が先に印を付けた予約は積まない', async () => {
    db.bookings = [booking(1)];
    db.claimed.add(BigInt(1));
    expect(await sendReminderMails({ now: evening })).toBe(0);
    expect(queue.kicked).toBe(0);
  });

  it('1件で失敗しても、ほかの予約は積む', async () => {
    db.bookings = [booking(1), booking(2)];
    db.failClaimFor = BigInt(1);
    expect(await sendReminderMails({ now: evening })).toBe(1);
    expect(queue.enqueued.map((m) => m.to)).toEqual(['m2@example.com']);
  });

  it('日本時間の18時より前は何もしない', async () => {
    db.bookings = [booking(1)];
    expect(await sendReminderMails({ now: new Date('2026-12-29T03:00:00Z') })).toBe(0);
  });

  it('kick: false なら積むだけで、送り始めない（定期処理がまとめて送る）', async () => {
    db.bookings = [booking(1)];
    expect(await sendReminderMails({ now: evening, kick: false })).toBe(1);
    expect(queue.kicked).toBe(0);
  });
});
