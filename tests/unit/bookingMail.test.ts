import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/admin/mailer', () => ({ sendMail: vi.fn() }));

import { buildBookingConfirmationMail, TICKET_QR_CID, type BookingMailData } from '@/lib/booking/bookingMail';

const data: BookingMailData = {
  bookingNumber: 'HAL-TEST-0001',
  recipientName: '山田 太郎',
  movieTitle: 'テスト映画',
  theaterName: 'Starry Theater',
  screenName: 'Screen 1',
  startTime: new Date('2026-12-10T01:00:00Z'),
  seats: [
    { label: 'E-5', ticketName: '一般', price: 1800 },
    { label: 'E-6', ticketName: '小学生・幼児', price: 1000 },
  ],
  totalAmount: 2800,
  isGuest: false,
};

// 予約確定メールの文面
describe('buildBookingConfirmationMail', () => {
  it('件名に予約番号、本文に作品・日本時間の開始時刻・座席・合計が入る', () => {
    const { subject, text } = buildBookingConfirmationMail(data, 'https://cinema.example');
    expect(subject).toContain('HAL-TEST-0001');
    expect(text).toContain('山田 太郎 様');
    expect(text).toContain('テスト映画');
    expect(text).toContain('10:00 開始');
    expect(text).toContain('E-5  一般  1,800円');
    expect(text).toContain('合計:     2,800円');
    expect(text).toContain('https://cinema.example/mypage');
  });

  it('ゲストにはゲスト予約の確認方法を案内し、URL がなければ載せない', () => {
    const { text } = buildBookingConfirmationMail({ ...data, isGuest: true, recipientName: null }, null);
    expect(text).toContain('お客様 様');
    expect(text).toContain('ゲスト予約の確認');
    expect(text).not.toContain('/mypage\n');
  });
});

// 予約確定メールの HTML 本文
describe('buildBookingConfirmationMail の HTML', () => {
  it('QR 画像を cid で埋め込み、文字は HTML 用に逃がす', () => {
    const { html } = buildBookingConfirmationMail({ ...data, movieTitle: '<script>映画</script>' }, null);
    expect(html).toContain(`cid:${TICKET_QR_CID}`);
    expect(html).toContain('&lt;script&gt;映画&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });
});
