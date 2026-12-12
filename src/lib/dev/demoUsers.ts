import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { createMemberId } from '@/lib/api/authPayload';
import { DEV_DEMO_ACCOUNTS, DEV_DEMO_PASSWORD, isDemoAccountEmail, isDevToolsEnabled } from '@/lib/dev/tools';

/** 開発用ツールを使えるか（開発環境で、デモアカウントでログイン中のときだけ） */
export async function canUseDevTools(): Promise<boolean> {
  if (!isDevToolsEnabled()) return false;
  const session = await auth();
  return isDemoAccountEmail(session?.user?.email);
}

/** デモユーザーを用意する（パスワードの再設定は resetPassword のときだけ） */
export async function ensureDemoUsers(
  client: PrismaClient = prisma,
  options: { resetPassword?: boolean } = {},
) {
  for (const account of DEV_DEMO_ACCOUNTS) {
    const existing = await client.user.findUnique({
      where: { email: account.email },
      select: { id: true, passwordHash: true },
    });

    const shouldSetPassword = options.resetPassword || !existing?.passwordHash;
    const passwordHash = shouldSetPassword
      ? await bcrypt.hash(DEV_DEMO_PASSWORD, 10)
      : undefined;

    if (!existing) {
      await client.user.create({
        data: {
          memberId: createMemberId(),
          email: account.email,
          passwordHash: passwordHash!,
          name: account.name,
          role: account.role,
        },
      });
      continue;
    }

    await client.user.update({
      where: { id: existing.id },
      data: {
        name: account.name,
        role: account.role,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
  }
}
