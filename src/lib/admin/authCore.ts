import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { ADMIN_ROLES, LOGIN_LOCK_MS, LOGIN_MAX_FAILURES } from './constants';

export type AdminLoginResult =
  | { ok: true; user: { id: string; email: string; name: string; role: string } }
  | { ok: false; code: 'invalid' | 'locked' };

/**
 * 管理画面ログインの認証（画面設計書：管理者ログイン）
 * - 運営管理者・運営スタッフのみ
 * - 5回連続で失敗したら15分間ロック（E0102）
 * - どちらが誤りかは示さない（E0101）
 */
export async function verifyAdminCredentials(emailRaw: string, password: string): Promise<AdminLoginResult> {
  const email = emailRaw.trim();
  if (!email || !password) return { ok: false, code: 'invalid' };

  const user = await prisma.user.findUnique({ where: { email } });
  // 停止中のアカウントは認証失敗と同じ扱い（理由は示さない）
  if (!user || !ADMIN_ROLES.includes(user.role) || user.status !== 'ACTIVE') return { ok: false, code: 'invalid' };

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) return { ok: false, code: 'locked' };

  const valid = !!user.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) {
    // ロック期間が明けていれば数え直す
    const base = user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLoginCount;
    const failed = base + 1;
    const locked = failed >= LOGIN_MAX_FAILURES;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: locked ? 0 : failed,
        lockedUntil: locked ? new Date(now.getTime() + LOGIN_LOCK_MS) : null,
      },
    });
    return { ok: false, code: locked ? 'locked' : 'invalid' };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
  });
  return { ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
}
