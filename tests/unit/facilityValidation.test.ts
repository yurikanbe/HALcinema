import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { facilityWhere, parseFacilitySearch } from '@/app/admin/(console)/facilities/queries';
import {
  inspectionDue,
  nextInspectionDate,
  sanitizeFacility,
  validateFacility,
  validateFacilityLog,
  type FacilityInput,
} from '@/app/admin/(console)/facilities/validation';

const today = new Date('2026-12-29T00:00:00Z');

/** 正しい入力値（一部だけ変えてテストする） */
function input(overrides: Partial<FacilityInput> = {}): FacilityInput {
  return {
    name: '4K レーザー映写機',
    category: 'PROJECTOR',
    screenId: '1',
    location: '',
    manufacturer: '',
    modelNumber: '',
    status: 'OPERATIONAL',
    installedOn: '2024-04-01',
    inspectionIntervalDays: '90',
    lastInspectedOn: '2026-12-01',
    note: '',
    ...overrides,
  };
}

// 設備の入力チェック
describe('validateFacility', () => {
  it('正しい入力ならエラーなし', () => {
    expect(validateFacility(input(), today)).toEqual({});
  });

  it('設備名・種類・状態は必須', () => {
    const e = validateFacility(input({ name: '', category: 'X', status: '' }), today);
    expect(Object.keys(e).sort()).toEqual(['category', 'name', 'status']);
  });

  it('共用部（スクリーンなし）は設置場所が必須', () => {
    expect(validateFacility(input({ screenId: '' }), today).location).toBeDefined();
    expect(validateFacility(input({ screenId: '', location: 'ロビー' }), today)).toEqual({});
  });

  it('未来の日付・日付でない値は受け付けない', () => {
    const e = validateFacility(input({ installedOn: '2027-01-01', lastInspectedOn: 'abc' }), today);
    expect(e.installedOn).toContain('今日より後');
    expect(e.lastInspectedOn).toContain('日付');
  });

  it('点検の間隔は1〜3650の整数', () => {
    expect(validateFacility(input({ inspectionIntervalDays: '0' }), today).inspectionIntervalDays).toBeDefined();
    expect(validateFacility(input({ inspectionIntervalDays: '1.5' }), today).inspectionIntervalDays).toBeDefined();
    expect(validateFacility(input({ inspectionIntervalDays: '3651' }), today).inspectionIntervalDays).toBeDefined();
    expect(validateFacility(input({ inspectionIntervalDays: '' }), today)).toEqual({});
  });

  it('文字数の上限を超えたらエラー', () => {
    expect(validateFacility(input({ name: 'あ'.repeat(101) }), today).name).toContain('100文字');
    expect(validateFacility(input({ note: 'あ'.repeat(1001) }), today).note).toContain('1000文字');
  });
});

// 記録の入力チェック
describe('validateFacilityLog', () => {
  it('種類・実施日・記録後の状態・内容は必須', () => {
    const e = validateFacilityLog({ kind: '', performedOn: '', statusAfter: '', summary: '' }, today);
    expect(Object.keys(e).sort()).toEqual(['kind', 'performedOn', 'statusAfter', 'summary']);
  });

  it('未来の実施日は受け付けない', () => {
    expect(validateFacilityLog({ kind: 'INSPECTION', performedOn: '2026-12-30', statusAfter: 'OPERATIONAL', summary: '点検' }, today).performedOn).toBeDefined();
    expect(validateFacilityLog({ kind: 'INSPECTION', performedOn: '2026-12-29', statusAfter: 'OPERATIONAL', summary: '点検' }, today)).toEqual({});
  });
});

// 入力値の整え方
describe('sanitizeFacility', () => {
  it('文字列以外は空にし、前後の空白を取る', () => {
    expect(sanitizeFacility({ name: '  空調 ', category: 1, screenId: null })).toMatchObject({ name: '空調', category: '', screenId: '' });
  });
});

// 次の点検日と期限
describe('nextInspectionDate と inspectionDue', () => {
  it('前回の点検日に間隔を足す。どちらかがなければ null', () => {
    expect(nextInspectionDate(new Date('2026-12-01T00:00:00Z'), 30)).toEqual(new Date('2026-12-31T00:00:00Z'));
    expect(nextInspectionDate(null, 30)).toBeNull();
    expect(nextInspectionDate(new Date('2026-12-01T00:00:00Z'), null)).toBeNull();
  });

  it('今日より前は期限切れ、14日以内は間近', () => {
    expect(inspectionDue(new Date('2026-12-28T00:00:00Z'), today)).toBe('overdue');
    expect(inspectionDue(new Date('2026-12-29T00:00:00Z'), today)).toBe('soon');
    expect(inspectionDue(new Date('2027-01-12T00:00:00Z'), today)).toBe('soon');
    expect(inspectionDue(new Date('2027-01-13T00:00:00Z'), today)).toBeNull();
    expect(inspectionDue(null, today)).toBeNull();
  });
});

// 設備一覧の検索条件
describe('parseFacilitySearch と facilityWhere', () => {
  it('不正な値は「すべて」にする', () => {
    expect(parseFacilitySearch({ place: 'x;drop', category: 'NOPE', status: 'OK', due: 'later' })).toEqual({
      keyword: '',
      place: '',
      category: '',
      status: '',
      due: '',
    });
  });

  it('条件がなければ絞り込まない', () => {
    expect(facilityWhere(parseFacilitySearch({}), today)).toEqual({});
  });

  it('共用部・期限切れの条件を作る', () => {
    const where = facilityWhere(parseFacilitySearch({ place: 'common', due: 'overdue', status: 'BROKEN' }), today);
    expect(where).toEqual({ AND: [{ screenId: null }, { status: 'BROKEN' }, { nextInspectionOn: { lt: today } }] });
  });

  it('スクリーンの ID は bigint にする', () => {
    expect(facilityWhere(parseFacilitySearch({ place: '3' }), today)).toEqual({ AND: [{ screenId: BigInt(3) }] });
  });
});
