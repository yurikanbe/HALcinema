import { prisma } from '@/lib/prisma';
import { checkPasswordWithLock } from '@/lib/account/loginLock';
import { passwordStamp } from '@/lib/account/passwordStamp';
import { isDevToolsEnabled, isSeedAccountEmail } from '@/lib/dev/tools';
import { ADMIN_ROLES } from './constants';

export type AdminLoginResult =
  | { ok: true; user: { id: string; email: string; name: string; role: string; pwStamp: string } }
  | { ok: false; code: 'invalid' | 'locked' };

/** 管理画面ログインの認証（5回連続で失敗したら15分ロック） */
export async function verifyAdminCredentials(emailRaw: string, password: string): Promise<AdminLoginResult> {
  const email = emailRaw.trim();
  if (!email || !password) return { ok: false, code: 'invalid' };
  // 公開しているパスワードのデモアカウントは、開発環境のときだけ使える
  if (isSeedAccountEmail(email) && !isDevToolsEnabled()) return { ok: false, code: 'invalid' };

  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  // 停止中のアカウントは認証失敗と同じ扱い（理由は示さない）
  if (!user || !ADMIN_ROLES.includes(user.role) || user.status !== 'ACTIVE') return { ok: false, code: 'invalid' };

  const check = await checkPasswordWithLock(user, password);
  if (check !== 'ok') return { ok: false, code: check };
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, pwStamp: passwordStamp(user.passwordHash) },
  };
}
