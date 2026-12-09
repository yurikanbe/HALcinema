import { describe, expect, it } from 'vitest';
import { isUndeliverableAddress } from '@/lib/admin/mailer';

// 送らない宛先
describe('isUndeliverableAddress', () => {
  it('デモ用の .test などのドメインは送らない', () => {
    expect(isUndeliverableAddress('demo-a@halcinema.test')).toBe(true);
    expect(isUndeliverableAddress('user@foo.example')).toBe(true);
  });

  it('通常のアドレスには送る', () => {
    expect(isUndeliverableAddress('someone@gmail.com')).toBe(false);
    expect(isUndeliverableAddress('test@example.com')).toBe(false);
  });
});
