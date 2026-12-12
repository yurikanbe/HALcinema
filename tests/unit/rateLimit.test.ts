import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowRequestInMemory as allowRequest } from '@/lib/api/rateLimit';

// 接続元ごとの回数制限
describe('allowRequest', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('上限までは通し、超えたら止める', () => {
    const key = `test-limit-${Math.random()}`;
    expect([1, 2, 3].map(() => allowRequest(key, 3, 60_000))).toEqual([true, true, true]);
    expect(allowRequest(key, 3, 60_000)).toBe(false);
  });

  it('時間が過ぎれば、また通す', () => {
    vi.useFakeTimers();
    const key = `test-window-${Math.random()}`;
    allowRequest(key, 1, 1_000);
    expect(allowRequest(key, 1, 1_000)).toBe(false);
    vi.advanceTimersByTime(1_001);
    expect(allowRequest(key, 1, 1_000)).toBe(true);
  });

  it('接続元が違えば別に数える', () => {
    const suffix = Math.random();
    expect(allowRequest(`a-${suffix}`, 1, 60_000)).toBe(true);
    expect(allowRequest(`b-${suffix}`, 1, 60_000)).toBe(true);
  });
});
