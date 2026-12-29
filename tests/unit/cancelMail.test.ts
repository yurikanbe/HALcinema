import { describe, expect, it } from 'vitest';
import { buildCancelMails, unreachableBookingNumbers, type RefundedBooking } from '@/app/admin/(console)/schedules/cancelMail';

const target = { id: BigInt(42), title: 'テスト作品', startTime: new Date('2026-12-30T01:00:00Z'), screenName: 'Starry 1' };

/** テスト用の返金した予約 */
function refunded(overrides: Partial<RefundedBooking>): RefundedBooking {
  return { userId: null, email: null, name: null, bookingNumber: 'B-1', target, ...overrides };
}

// 上映中止のメール
describe('buildCancelMails', () => {
  it('メールアドレスのある予約にだけ作り、上映ごとにまとめられるよう上映の ID を付ける', () => {
    const mails = buildCancelMails([
      refunded({ email: 'a@example.com', name: '山田', bookingNumber: 'B-1' }),
      refunded({ userId: 'u2', bookingNumber: 'B-2' }),
    ]);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'a@example.com', category: 'screening_cancel', refId: '42', label: 'B-1' });
    expect(mails[0].text).toContain('山田 様');
    expect(mails[0].text).toContain('予約番号：B-1');
    expect(mails[0].text).toContain('2026/12/30');
  });

  it('名前がなければ「お客様」と書く', () => {
    expect(buildCancelMails([refunded({ email: 'g@example.com' })])[0].text.startsWith('お客様 様')).toBe(true);
  });
});

// メールで知らせられない予約
describe('unreachableBookingNumbers', () => {
  it('メールアドレスのないゲスト予約だけを返す（会員はアプリ内通知が届く）', () => {
    expect(
      unreachableBookingNumbers([
        refunded({ bookingNumber: 'G-1' }),
        refunded({ userId: 'u1', bookingNumber: 'M-1' }),
        refunded({ email: 'x@example.com', bookingNumber: 'G-2' }),
      ]),
    ).toEqual(['G-1']);
  });
});
