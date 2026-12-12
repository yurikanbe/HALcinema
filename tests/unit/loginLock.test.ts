import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';

const db = vi.hoisted(() => ({ updates: [] as Record<string, unknown>[] }));
vi.mock('@/lib/prisma', () => ({
  prisma: { user: { update: async ({ data }: { data: Record<string, unknown> }) => db.updates.push(data) } },
}));

import { checkPasswordWithLock } from '@/lib/account/loginLock';

const passwordHash = bcrypt.hashSync('right-pass1', 4);

/** テスト用のユーザー */
function user(overrides: Partial<{ failedLoginCount: number; lockedUntil: Date | null }> = {}) {
  return { id: 'u1', passwordHash, failedLoginCount: 0, lockedUntil: null, ...overrides };
}

// ログインの失敗回数とロック
describe('checkPasswordWithLock', () => {
  beforeEach(() => {
    db.updates = [];
  });

  it('正しいパスワードなら成功し、失敗回数を戻す', async () => {
    expect(await checkPasswordWithLock(user({ failedLoginCount: 3 }), 'right-pass1')).toBe('ok');
    expect(db.updates[0]).toMatchObject({ failedLoginCount: 0, lockedUntil: null });
  });

  it('間違えると失敗回数を1つ増やす', async () => {
    expect(await checkPasswordWithLock(user({ failedLoginCount: 1 }), 'wrong')).toBe('invalid');
    expect(db.updates[0]).toMatchObject({ failedLoginCount: 2, lockedUntil: null });
  });

  it('5回目の失敗でロックする', async () => {
    expect(await checkPasswordWithLock(user({ failedLoginCount: 4 }), 'wrong')).toBe('locked');
    expect(db.updates[0].lockedUntil).toBeInstanceOf(Date);
  });

  it('ロック中は正しいパスワードでも通さない', async () => {
    const lockedUntil = new Date(Date.now() + 60_000);
    expect(await checkPasswordWithLock(user({ lockedUntil }), 'right-pass1')).toBe('locked');
    expect(db.updates).toHaveLength(0);
  });

  it('ロックが明けたら数え直す', async () => {
    const lockedUntil = new Date(Date.now() - 1_000);
    expect(await checkPasswordWithLock(user({ failedLoginCount: 4, lockedUntil }), 'wrong')).toBe('invalid');
    expect(db.updates[0]).toMatchObject({ failedLoginCount: 1 });
  });
});
