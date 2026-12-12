import { describe, expect, it } from 'vitest';
import { isSeedAccountEmail } from '@/lib/dev/tools';

// シードのデモアカウントの判定
describe('isSeedAccountEmail', () => {
  it('halcinema.test のアドレスは大文字・前後の空白があってもデモ扱い', () => {
    expect(isSeedAccountEmail('demo-staff@halcinema.test')).toBe(true);
    expect(isSeedAccountEmail(' Demo-Admin@HALCINEMA.TEST ')).toBe(true);
  });

  it('ほかのドメインはデモ扱いしない', () => {
    expect(isSeedAccountEmail('user@halcinema.jp')).toBe(false);
    expect(isSeedAccountEmail('halcinema.test@example.com')).toBe(false);
  });
});
