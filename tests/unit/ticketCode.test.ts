import { describe, expect, it } from 'vitest';
import { buildTicketCode, verifyTicketCode } from '@/lib/booking/ticketCode';

// 入場用 QR の文字列
describe('buildTicketCode / verifyTicketCode', () => {
  it('作った文字列は確かめると予約番号に戻る', () => {
    const code = buildTicketCode('HAL-ABC-12345678');
    expect(code.startsWith('HALCINEMA:HAL-ABC-12345678:')).toBe(true);
    expect(verifyTicketCode(code)).toBe('HAL-ABC-12345678');
  });

  it('予約番号や署名を書き換えたものは通さない', () => {
    const code = buildTicketCode('HAL-ABC-12345678');
    expect(verifyTicketCode(code.replace('HAL-ABC-12345678', 'HAL-ABC-99999999'))).toBeNull();
    expect(verifyTicketCode(`${code.slice(0, -1)}x`)).toBeNull();
    expect(verifyTicketCode('HAL-ABC-12345678')).toBeNull();
    expect(verifyTicketCode(`${code}:extra`)).toBeNull();
  });
});
