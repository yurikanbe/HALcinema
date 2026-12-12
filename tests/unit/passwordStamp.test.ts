import { describe, expect, it } from 'vitest';
import { passwordStamp } from '@/lib/account/passwordStamp';

// パスワードの指紋
describe('passwordStamp', () => {
  it('同じハッシュなら同じ値、変われば違う値になる', () => {
    expect(passwordStamp('$2a$10$aaa')).toBe(passwordStamp('$2a$10$aaa'));
    expect(passwordStamp('$2a$10$aaa')).not.toBe(passwordStamp('$2a$10$bbb'));
  });

  it('元のハッシュは含まない短い値になる', () => {
    const stamp = passwordStamp('$2a$10$secret-hash-value');
    expect(stamp).toHaveLength(16);
    expect(stamp).not.toContain('secret');
  });
});
