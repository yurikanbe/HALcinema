import { describe, expect, it } from 'vitest';
import { BOARD_END, BOARD_START, clampStart, findConflicts, minuteLabel, snapMinute } from '@/app/admin/(console)/schedules/board';

// 並べ替えモードの計算
describe('findConflicts', () => {
  it('入れ替え15分を含めて重なる回を見つける', () => {
    const c = findConflicts([
      { key: 'a', screenId: '1', start: 600, duration: 120 },
      { key: 'b', screenId: '1', start: 730, duration: 60 },
    ]);
    expect(c.get('b')).toBe('a');
    expect(c.get('a')).toBe('b');
  });

  it('15分以上あいていれば重ならない。別スクリーンも対象外', () => {
    const c = findConflicts([
      { key: 'a', screenId: '1', start: 600, duration: 120 },
      { key: 'b', screenId: '1', start: 735, duration: 60 },
      { key: 'c', screenId: '2', start: 610, duration: 60 },
    ]);
    expect(c.size).toBe(0);
  });

  it('長い回が後ろの複数の回にかぶるときも見つける', () => {
    const c = findConflicts([
      { key: 'long', screenId: '1', start: 600, duration: 300 },
      { key: 'short', screenId: '1', start: 620, duration: 20 },
      { key: 'later', screenId: '1', start: 800, duration: 60 },
    ]);
    expect(c.has('later')).toBe(true);
  });
});

describe('snapMinute / clampStart / minuteLabel', () => {
  it('5分刻みに丸め、表示範囲に収める', () => {
    expect(snapMinute(612)).toBe(610);
    expect(snapMinute(613)).toBe(615);
    expect(clampStart(BOARD_START - 30, 100)).toBe(BOARD_START);
    expect(clampStart(BOARD_END, 100)).toBe(BOARD_END - 100);
  });

  it('24時を超えた分は翌日の時刻で表示する', () => {
    expect(minuteLabel(600)).toBe('10:00');
    expect(minuteLabel(1470)).toBe('00:30');
  });
});
