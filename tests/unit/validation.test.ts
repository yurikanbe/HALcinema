import { describe, expect, it } from 'vitest';
import { assertSignupPayload } from '@/lib/api/authPayload';
import { isEmail, isStrongPassword } from '@/lib/admin/validation';

// 会員登録の入力チェック
describe('assertSignupPayload', () => {
  it('メールアドレスは前後の空白を除いて小文字にする', () => {
    const result = assertSignupPayload({ name: ' 山田 ', email: ' Taro@Example.COM ', password: 'abcd1234' });
    expect(result).toEqual({ name: '山田', email: 'taro@example.com', password: 'abcd1234' });
  });

  it.each([
    [{ email: 'a@b.jp', password: 'abcd1234' }, 'お名前'],
    [{ name: 'a', email: 'not-mail', password: 'abcd1234' }, 'メールアドレス'],
    [{ name: 'a', email: 'a@b.jp', password: 'short' }, '8文字'],
    [{ name: 'a', email: 'a@b.jp', password: 'abcdefgh' }, '英字と数字'],
    [null, '形式'],
  ])('不正な入力はエラーにする %#', (input, message) => {
    expect(() => assertSignupPayload(input)).toThrow(message);
  });
});

// 管理画面の入力チェック
describe('isEmail / isStrongPassword', () => {
  it('メールアドレスの形式を見分ける', () => {
    expect(isEmail('staff@halcinema.test')).toBe(true);
    expect(isEmail('staff@')).toBe(false);
  });

  it('パスワードは8文字以上で英字と数字を両方含む', () => {
    expect(isStrongPassword('abcd1234')).toBe(true);
    expect(isStrongPassword('abcdefgh')).toBe(false);
    expect(isStrongPassword('12345678')).toBe(false);
    expect(isStrongPassword('abc123')).toBe(false);
  });
});
