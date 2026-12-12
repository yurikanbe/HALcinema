import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { PASSWORD_RESET_TTL_MS } from './constants';

/** トークンを保存用にハッシュ化する */
export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

/** 有効な再設定トークンなら対象ユーザーIDを返す（期限切れ・使用済みは null） */
export async function findValidResetToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.usedAt || row.expiresAt <= new Date()) return null;
  return row;
}

/** 再設定トークンを発行する（同じユーザーの古い未使用トークンは無効にする） */
export async function issueResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    prisma.passwordResetToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS) },
    }),
  ]);
  return token;
}
