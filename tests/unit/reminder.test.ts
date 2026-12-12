import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/admin/mailer', () => ({ sendMail: vi.fn() }));

import { buildReminderMail, isReminderTime, reminderWindow } from '@/lib/booking/reminder';

// 上映前日のリマインド
describe('reminderWindow', () => {
  it('日本時間で翌日の0時から24時までを返す', () => {
    // 日本時間 12/12 23:30
    const { gte, lt } = reminderWindow(new Date('2026-12-12T14:30:00Z'));
    expect(gte.toISOString()).toBe('2026-12-12T15:00:00.000Z');
    expect(lt.toISOString()).toBe('2026-12-13T15:00:00.000Z');
  });

  it('日本時間の0時すぎでも、その翌日を対象にする', () => {
    // 日本時間 12/13 00:10
    const { gte } = reminderWindow(new Date('2026-12-12T15:10:00Z'));
    expect(gte.toISOString()).toBe('2026-12-13T15:00:00.000Z');
  });
});

// リマインドを送る時刻
describe('isReminderTime', () => {
  it('日本時間の18時より前は送らない', () => {
    // 日本時間 12/13 00:10 と 17:59
    expect(isReminderTime(new Date('2026-12-12T15:10:00Z'))).toBe(false);
    expect(isReminderTime(new Date('2026-12-13T08:59:00Z'))).toBe(false);
  });

  it('日本時間の18時から24時までは送る', () => {
    // 日本時間 12/13 18:00 と 23:50
    expect(isReminderTime(new Date('2026-12-13T09:00:00Z'))).toBe(true);
    expect(isReminderTime(new Date('2026-12-13T14:50:00Z'))).toBe(true);
  });
});

// リマインドメールの文面
describe('buildReminderMail', () => {
  const data = {
    recipientName: '山田 太郎',
    bookingNumber: 'HAL-TEST-0001',
    movieTitle: 'テスト映画',
    startTime: new Date('2026-12-13T01:00:00Z'),
    place: 'Starry Theater Screen 1',
    seatLabels: ['D-4', 'D-5'],
    isGuest: false,
  };

  it('件名に作品名、本文に日本時間の開始時刻と座席・チケットの URL が入る', () => {
    const { subject, text } = buildReminderMail(data, 'https://cinema.example/mypage/history/1/ticket');
    expect(subject).toContain('テスト映画');
    expect(text).toContain('10:00 開始');
    expect(text).toContain('D-4 D-5');
    expect(text).toContain('https://cinema.example/mypage/history/1/ticket');
  });

  it('ゲストには確定メールの QR を案内する', () => {
    const { text } = buildReminderMail({ ...data, isGuest: true, recipientName: null }, null);
    expect(text).toContain('お客様 様');
    expect(text).toContain('予約確定メール');
  });
});
