'use server';

import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { ADMIN_ROLES } from '@/lib/admin/constants';
import { sendMail } from '@/lib/admin/mailer';
import { msg } from '@/lib/admin/messages';
import { findValidResetToken, issueResetToken } from '@/lib/admin/passwordReset';
import { adminRoutes } from '@/lib/admin/routes';
import { isEmail, isStrongPassword } from '@/lib/admin/validation';

export interface ResetState {
  error?: string;
  info?: string;
  fieldErrors?: Record<string, string>;
}

/** メール内リンクの基準 URL（Host ヘッダーは偽装できるため、使うのは開発時だけ） */
async function baseUrl(): Promise<string | null> {
  const fixed = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL;
  if (fixed) return fixed.replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production') return null;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${host}`;
}

/** 送信ボタン押下(onClickSend)：登録の有無にかかわらず I0101 を表示する */
export async function sendResetMailAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return { fieldErrors: { email: msg('E0001', 'メールアドレス') } };
  if (!isEmail(email)) return { fieldErrors: { email: msg('E0003', 'メールアドレス') } };

  const user = await prisma.user.findUnique({ where: { email } });
  if (user && ADMIN_ROLES.includes(user.role) && user.status === 'ACTIVE') {
    const base = await baseUrl();
    if (!base) {
      console.error('[password-reset] NEXTAUTH_URL が未設定のため、再設定メールを送れません');
      return { info: msg('I0101') };
    }
    const token = await issueResetToken(user.id);
    const url = `${base}${adminRoutes.passwordReset()}?token=${token}`;
    await sendMail({
      to: user.email,
      subject: '【HAL CINEMA 管理】パスワード再設定のご案内',
      text: `${user.name} 様\n\n次のリンクから新しいパスワードを設定してください。\nリンクの有効期限は1時間です。\n\n${url}\n\nお心当たりがない場合は、このメールを破棄してください。`,
    });
  }
  return { info: msg('I0101') };
}

/** 設定ボタン押下(onClickSetPassword)：更新後、管理者ログインへ遷移し I0102 を表示する */
export async function setPasswordAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const token = String(formData.get('token') ?? '');
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  const fieldErrors: Record<string, string> = {};
  if (!password) fieldErrors.password = msg('E0001', '新しいパスワード');
  else if (!isStrongPassword(password)) fieldErrors.password = msg('E0003', '新しいパスワード');
  if (!confirm) fieldErrors.confirm = msg('E0001', '新しいパスワード(確認)');
  else if (!fieldErrors.password && password !== confirm) fieldErrors.confirm = msg('E0103');
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const row = await findValidResetToken(token);
  if (!row) return { error: msg('E0104') };

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } }),
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  redirect(`${adminRoutes.login()}?msg=I0102`);
}
