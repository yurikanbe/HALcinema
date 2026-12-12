import bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { LOGIN_LOCK_MS, LOGIN_MAX_FAILURES } from '@/lib/admin/constants';

export type PasswordCheck = 'ok' | 'invalid' | 'locked';

/** パスワードを確かめる（5回続けて失敗したら15分ロック。会員・管理者共通） */
export async function checkPasswordWithLock(
  user: Pick<User, 'id' | 'passwordHash' | 'failedLoginCount' | 'lockedUntil'>,
  password: string,
): Promise<PasswordCheck> {
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) return 'locked';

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
    return locked ? 'locked' : 'invalid';
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
  });
  return 'ok';
}
