import { describe, expect, it } from 'vitest';
import { canOrderFood, canOrderFoodForScreening, foodOrderPhase } from '@/lib/concession/window';

const start = new Date('2026-12-11T10:00:00+09:00');
const end = new Date('2026-12-11T12:00:00+09:00');
/** 日本時間の 12/11 の時刻 */
const at = (hhmm: string) => new Date(`2026-12-11T${hhmm}:00+09:00`);

// 館内フードの注文時間
describe('foodOrderPhase', () => {
  it('上映前・開始20分まで・それ以降・終了後を見分ける', () => {
    expect(foodOrderPhase(start, end, at('09:30'))).toBe('before');
    expect(foodOrderPhase(start, end, at('10:00'))).toBe('early');
    expect(foodOrderPhase(start, end, at('10:19'))).toBe('early');
    expect(foodOrderPhase(start, end, at('10:20'))).toBe('closed');
    expect(foodOrderPhase(start, end, at('11:59'))).toBe('closed');
    expect(foodOrderPhase(start, end, at('12:00'))).toBe('after');
  });

  it('上映中盤だけ注文できない', () => {
    expect(canOrderFood(start, end, at('09:00'))).toBe(true);
    expect(canOrderFood(start, end, at('11:00'))).toBe(false);
    expect(canOrderFood(start, end, at('12:30'))).toBe(true);
  });

  it('上映中に食べる注文は、開始20分後まで', () => {
    expect(canOrderFoodForScreening(start, end, at('10:10'))).toBe(true);
    expect(canOrderFoodForScreening(start, end, at('12:30'))).toBe(false);
  });
});
