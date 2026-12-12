import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/admin/mailer', () => ({ sendMail: vi.fn() }));

import { buildConcessionOrderMail, type ConcessionOrderMailData } from '@/lib/concession/orderMail';

const data: ConcessionOrderMailData = {
  pickupCode: 'FTEST123',
  recipientName: '山田 太郎',
  orderedAt: new Date('2026-12-10T00:40:00Z'),
  counterName: 'Starry 受取A',
  counterLocation: 'Starry 1 スクリーン入口左',
  movieTitle: 'テスト映画',
  screeningStart: new Date('2026-12-10T01:00:00Z'),
  items: [
    { name: 'ポップコーンセット M', optionLabel: '味：塩 / ドリンク：コーラ', quantity: 2, unitPrice: 980 },
    { name: 'チュロス（シナモン）', optionLabel: null, quantity: 1, unitPrice: 400 },
  ],
  totalAmount: 2360,
};

// 館内フード注文完了メールの文面
describe('buildConcessionOrderMail', () => {
  it('件名に受け取り番号、本文に受け取り場所・商品・選択肢・合計・上映が入る', () => {
    const { subject, text } = buildConcessionOrderMail(data, 'https://cinema.example');
    expect(subject).toContain('FTEST123');
    expect(text).toContain('山田 太郎 様');
    expect(text).toContain('Starry 受取A（Starry 1 スクリーン入口左）');
    expect(text).toContain('ポップコーンセット M ×2  1,960円');
    expect(text).toContain('（味：塩 / ドリンク：コーラ）');
    expect(text).toContain('2,360円');
    expect(text).toContain('テスト映画');
    expect(text).toContain('10:00 開始');
    expect(text).toContain('https://cinema.example/mypage/orders');
  });

  it('上映情報やURLがなければその行を出さない', () => {
    const { text } = buildConcessionOrderMail({ ...data, movieTitle: null, screeningStart: null }, null);
    expect(text).not.toContain('ご予約の上映');
    expect(text).not.toContain('/mypage/orders');
  });
});
