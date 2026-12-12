import { afterEach, describe, expect, it, vi } from 'vitest';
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

// 署名に使う鍵
describe('署名の鍵', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('NEXTAUTH_SECRET だけが設定されていればそれで署名する', () => {
    vi.stubEnv('AUTH_SECRET', '');
    const fallback = buildTicketCode('HAL-ABC-12345678');
    vi.stubEnv('NEXTAUTH_SECRET', 'next-auth-secret');
    expect(buildTicketCode('HAL-ABC-12345678')).not.toBe(fallback);
  });

  it('本番で鍵がないときは固定値で署名せずエラーにする', () => {
    vi.stubEnv('AUTH_SECRET', '');
    vi.stubEnv('NEXTAUTH_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => buildTicketCode('HAL-ABC-12345678')).toThrow();
  });
});
