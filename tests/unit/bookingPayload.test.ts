import { describe, expect, it, vi } from 'vitest';
import { asBigIntId, assertCreateBookingPayload, createBookingNumber, InvalidIdError, optionalBigIntId } from '@/lib/api/bookingPayload';
import { toJsonSafe, userMessage } from '@/lib/api/response';

// ID の入力チェック
describe('asBigIntId と optionalBigIntId', () => {
  it('正の整数（数値・文字列）だけを受け付ける', () => {
    expect(asBigIntId(12, 'id')).toBe(BigInt(12));
    expect(asBigIntId('34', 'id')).toBe(BigInt(34));
    expect(asBigIntId(BigInt(5), 'id')).toBe(BigInt(5));
  });

  it('0・負の数・小数・先頭0・数字以外は InvalidIdError', () => {
    for (const bad of [0, -1, 1.5, '012', '1e3', '1;drop', null, {}]) {
      expect(() => asBigIntId(bad, 'seatId')).toThrow(InvalidIdError);
    }
  });

  it('省略可の ID は空なら null', () => {
    expect(optionalBigIntId('', 'id')).toBeNull();
    expect(optionalBigIntId(undefined, 'id')).toBeNull();
    expect(optionalBigIntId('7', 'id')).toBe(BigInt(7));
  });
});

// 予約作成の入力チェック
describe('assertCreateBookingPayload', () => {
  const seat = { seatId: '1', ticketTypeId: '1' };

  it('上映回と座席が必須', () => {
    expect(() => assertCreateBookingPayload(null)).toThrow('リクエストの形式');
    expect(() => assertCreateBookingPayload({ seats: [seat] })).toThrow('上映回');
    expect(() => assertCreateBookingPayload({ screeningId: '1', seats: [] })).toThrow('1席以上');
  });

  it('1回に選べるのは6席まで', () => {
    expect(() => assertCreateBookingPayload({ screeningId: '1', seats: Array(7).fill(seat) })).toThrow('6席まで');
    expect(assertCreateBookingPayload({ screeningId: '1', seats: Array(6).fill(seat) }).seats).toHaveLength(6);
  });

  it('座席・券種・交換の ID が不正なら受け付けない', () => {
    expect(() => assertCreateBookingPayload({ screeningId: '1', seats: [{ seatId: 'x', ticketTypeId: '1' }] })).toThrow(InvalidIdError);
    expect(() => assertCreateBookingPayload({ screeningId: '1', seatMoveRequestIds: ['-1'] })).toThrow(InvalidIdError);
    expect(() => assertCreateBookingPayload({ screeningId: '1', seats: [seat], buyoutTickets: [{ requestId: '1', ticketTypeId: '0' }] })).toThrow(InvalidIdError);
  });

  it('座席交換だけの予約も受け付け、配列でない値は空にそろえる', () => {
    expect(assertCreateBookingPayload({ screeningId: '1', seatMoveRequestIds: ['3'], buyoutTickets: 'x' })).toMatchObject({ seats: [], buyoutTickets: [] });
  });
});

// 予約番号
describe('createBookingNumber', () => {
  it('HAL- で始まり、毎回ちがう', () => {
    const a = createBookingNumber();
    expect(a).toMatch(/^HAL-[0-9A-Z]+-[0-9A-F]{8}$/);
    expect(createBookingNumber()).not.toBe(a);
  });
});

// API の応答
describe('toJsonSafe と userMessage', () => {
  it('BigInt を文字列にする', () => {
    expect(toJsonSafe({ id: BigInt(1), list: [BigInt(2)] })).toEqual({ id: '1', list: ['2'] });
  });

  it('自前のエラーの文面は見せ、内部エラーは決まった文面にする', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(userMessage(new Error('席が埋まりました'), '失敗しました')).toBe('席が埋まりました');
    expect(userMessage(new InvalidIdError('ID が不正'), '失敗しました')).toBe('ID が不正');
    expect(userMessage(new TypeError('connection refused 10.0.0.1'), '失敗しました')).toBe('失敗しました');
    expect(userMessage('文字列', '失敗しました')).toBe('失敗しました');
    spy.mockRestore();
  });
});
