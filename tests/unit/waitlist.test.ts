import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/admin/mailer', () => ({ sendMail: vi.fn() }));
vi.mock('@/lib/movies/screeningAutoFill', () => ({ ensureUpcomingScreenings: vi.fn() }));

import { buildWaitlistMail } from '@/lib/booking/waitlist';

// 空席のお知らせメールの文面
describe('buildWaitlistMail', () => {
  it('作品・日本時間の開始時刻・予約の URL が入る', () => {
    const { subject, text } = buildWaitlistMail(
      { recipientName: '山田 太郎', movieTitle: 'テスト映画', startTime: new Date('2026-12-13T01:00:00Z'), place: 'Starry Theater' },
      'https://cinema.example/reserve?movieId=test',
    );
    expect(subject).toContain('空席が出ました');
    expect(text).toContain('山田 太郎 様');
    expect(text).toContain('10:00 開始');
    expect(text).toContain('先着順');
    expect(text).toContain('https://cinema.example/reserve?movieId=test');
  });
});
