import { describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { verificationToken: { findFirst: db.findFirst } } }));
vi.mock('@/lib/admin/mailer', () => ({ sendMail: vi.fn() }));

import { buildVerificationMail, completeEmailVerification } from '@/lib/account/emailVerification';

// 会員登録時のメール確認
describe('emailVerification', () => {
  it('確認メールに宛名とリンクが入る', () => {
    const { subject, text } = buildVerificationMail('山田 太郎', 'https://cinema.example/signup/verify?token=abc');
    expect(subject).toContain('メールアドレスの確認');
    expect(text).toContain('山田 太郎 様');
    expect(text).toContain('https://cinema.example/signup/verify?token=abc');
  });

  it('形式の違うトークンは DB を見ずに断る', async () => {
    expect(await completeEmailVerification('not-a-token')).toBe('invalid');
    expect(db.findFirst).not.toHaveBeenCalled();
  });

  it('見つからないトークンは invalid、期限切れは expired', async () => {
    const token = 'a'.repeat(64);
    db.findFirst.mockResolvedValueOnce(null);
    expect(await completeEmailVerification(token)).toBe('invalid');
    db.findFirst.mockResolvedValueOnce({ identifier: 'verify:a@b.jp', token: 'x', expires: new Date(Date.now() - 1000) });
    expect(await completeEmailVerification(token)).toBe('expired');
  });
});
