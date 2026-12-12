import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ user: null as { id: string; role: string } | null }));
vi.mock('@/lib/api/session', () => ({ getSessionUser: async () => session.user }));

import { canAccessBooking } from '@/lib/booking/bookingAccess';

const memberBooking = { userId: 'user-1', bookingNumber: 'HAL-1', guestEmail: null };
const guestBooking = { userId: null, bookingNumber: 'HAL-2', guestEmail: 'Guest@Example.com' };

// 予約を操作できる本人か
describe('canAccessBooking', () => {
  beforeEach(() => {
    session.user = null;
  });

  it('会員の予約は本人だけが操作できる', async () => {
    session.user = { id: 'user-1', role: 'MEMBER' };
    expect(await canAccessBooking(memberBooking)).toBe(true);
    session.user = { id: 'user-2', role: 'MEMBER' };
    expect(await canAccessBooking(memberBooking)).toBe(false);
    session.user = null;
    expect(await canAccessBooking(memberBooking)).toBe(false);
  });

  it('ゲストの予約は予約番号とメールアドレスが両方合えば操作できる（大文字小文字は区別しない）', async () => {
    expect(await canAccessBooking(guestBooking, { bookingNumber: 'HAL-2', guestEmail: 'guest@example.com' })).toBe(true);
    expect(await canAccessBooking(guestBooking, { bookingNumber: 'HAL-2', guestEmail: 'other@example.com' })).toBe(false);
    expect(await canAccessBooking(guestBooking, { bookingNumber: 'HAL-9', guestEmail: 'guest@example.com' })).toBe(false);
    expect(await canAccessBooking(guestBooking, {})).toBe(false);
  });
});
