import { describe, expect, it } from 'vitest';
import { bookingIcsFileName, buildBookingIcs } from '@/lib/booking/calendar';

const input = {
  bookingNumber: 'HAL-TEST-0001',
  movieTitle: 'テスト映画\; 特別版, 字幕',
  startTime: '2026-12-13T01:00:00.000Z',
  endTime: '2026-12-13T03:10:00.000Z',
  location: 'HAL CINEMA Starry Theater',
  seatLabels: ['D4', 'D5'],
  url: 'https://cinema.example/mypage/history/1/ticket',
};

// 予約のカレンダー登録ファイル
describe('buildBookingIcs', () => {
  it('開始・終了を UTC で入れ、予約番号を UID にする', () => {
    const ics = buildBookingIcs(input, new Date('2026-12-12T00:00:00Z'));
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('UID:HAL-TEST-0001@halcinema');
    expect(ics).toContain('DTSTART:20261213T010000Z');
    expect(ics).toContain('DTEND:20261213T031000Z');
    expect(ics).toContain('DTSTAMP:20261212T000000Z');
    expect(ics).toContain('TRIGGER:-PT1H');
  });

  it('区切り記号を逃がし、行は CRLF で75バイト以内に折り返す', () => {
    const ics = buildBookingIcs(input);
    expect(ics.replace(/\r\n /g, '')).toContain('テスト映画\\; 特別版\\, 字幕');
    const lines = ics.split('\r\n');
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('ファイル名に予約番号を入れる', () => {
    expect(bookingIcsFileName('HAL-TEST-0001')).toBe('halcinema-HAL-TEST-0001.ics');
  });
});
