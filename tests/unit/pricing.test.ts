import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICES, seatPrice, ticketPricer } from '@/lib/booking/pricing';

const ticketTypes = [
  { nameJa: '一般', basePrice: 1800 },
  { nameJa: '大学生等', basePrice: 1600 },
  { nameJa: '小学生・幼児', basePrice: 1000 },
];

// 劇場の基本料金と券種の料金
describe('ticketPricer', () => {
  it('既定の料金なら券種の料金のまま', () => {
    const price = ticketPricer(DEFAULT_PRICES, ticketTypes, 'Starry Theater');
    expect(price(1800)).toBe(1800);
    expect(price(1000)).toBe(1000);
  });

  it('劇場の基本料金を変えると、一般との差額を保って全券種が動く', () => {
    const price = ticketPricer({ ...DEFAULT_PRICES, abyssBasePrice: 2000 }, ticketTypes, 'Abyss Theater');
    expect(price(1800)).toBe(2000);
    expect(price(1600)).toBe(1800);
    expect(price(1000)).toBe(1200);
  });

  it('別の劇場の料金設定は影響しない', () => {
    const price = ticketPricer({ ...DEFAULT_PRICES, abyssBasePrice: 2000 }, ticketTypes, 'Cyber Theater');
    expect(price(1800)).toBe(1800);
  });

  it('値下げしても 0 円より下にはならない', () => {
    const price = ticketPricer({ ...DEFAULT_PRICES, starryBasePrice: 500 }, ticketTypes, 'Starry Theater');
    expect(price(1000)).toBe(0);
  });

  it('3劇場以外は券種の料金のまま', () => {
    const price = ticketPricer({ ...DEFAULT_PRICES, starryBasePrice: 2500 }, ticketTypes, 'Other');
    expect(price(1800)).toBe(1800);
  });
});

// プレミアム席の追加料金
describe('seatPrice', () => {
  it('通常席は券種の料金のまま、プレミアム席は追加料金が付く', () => {
    expect(seatPrice(1800, false)).toBe(1800);
    expect(seatPrice(1800, true)).toBeGreaterThan(1800);
  });
});
