import { describe, expect, it } from 'vitest';
import { formatJstIsoDate, formatJstTime } from '@/lib/jstDate';

// 日本時間での表示
describe('jstDate', () => {
  it('UTC の日時を日本時間の日付・時刻にする（日付をまたぐ場合も）', () => {
    const value = new Date('2026-12-09T15:30:00Z');
    expect(formatJstIsoDate(value)).toBe('2026-12-10');
    expect(formatJstTime(value)).toBe('00:30');
  });
});
