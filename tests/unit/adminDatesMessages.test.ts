import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, fromDateInputValue, jstDbDate, startOfJstDay, startOfJstMonth, toDateInputValue } from '@/lib/admin/dates';
import { FLASH_MESSAGE_IDS, MESSAGES, messageKind, msg, readFlash } from '@/lib/admin/messages';

// 管理画面の日付（日本時間で区切る）
describe('管理画面の日付', () => {
  // 日本時間 2026/12/29 08:30（UTC では前日の 23:30）
  const now = new Date('2026-12-28T23:30:00Z');

  it('日本時間の0時・月初を返す', () => {
    expect(startOfJstDay(now)).toEqual(new Date('2026-12-28T15:00:00Z'));
    expect(startOfJstDay(now, 1)).toEqual(new Date('2026-12-29T15:00:00Z'));
    expect(startOfJstMonth(now)).toEqual(new Date('2026-11-30T15:00:00Z'));
    expect(startOfJstMonth(now, 1)).toEqual(new Date('2026-12-31T15:00:00Z'));
  });

  it('日付だけの値は日本時間の今日（UTC 0:00）にする', () => {
    expect(jstDbDate(0, now)).toEqual(new Date('2026-12-29T00:00:00Z'));
    expect(jstDbDate(-1, now)).toEqual(new Date('2026-12-28T00:00:00Z'));
  });

  it('入力欄の値と相互に変換する', () => {
    expect(fromDateInputValue('2026-12-29')).toEqual(new Date('2026-12-29T00:00:00Z'));
    expect(fromDateInputValue('2026/12/29')).toBeNull();
    expect(fromDateInputValue('2026-13-45')).toBeNull();
    expect(toDateInputValue(new Date('2026-12-29T00:00:00Z'))).toBe('2026-12-29');
    expect(toDateInputValue(null)).toBe('');
  });

  it('日本時間で表示する', () => {
    expect(formatDate(now)).toBe('2026/12/29');
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime(now)).toBe('2026/12/29(火) 08:30');
  });
});

// メッセージ
describe('管理画面のメッセージ', () => {
  it('引数を埋め込む', () => {
    expect(msg('E0002', '設備名', 100)).toBe('設備名は100文字以内で入力してください。');
    expect(msg('E0110', 3)).toContain('3件のアカウント');
  });

  it('ID の頭文字で種類を決める', () => {
    expect(messageKind('E0010')).toBe('error');
    expect(messageKind('W0009')).toBe('warning');
    expect(messageKind('I0011')).toBe('info');
  });

  it('URL から受け取るのは決めたメッセージだけ', () => {
    expect(readFlash('I0011')).toBe('I0011');
    expect(readFlash('E0001')).toBeNull();
    expect(readFlash(['I0001'])).toBeNull();
    for (const id of FLASH_MESSAGE_IDS) expect(MESSAGES[id]).not.toMatch(/\{\d\}/);
  });
});
