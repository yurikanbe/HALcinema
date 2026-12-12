'use server';

import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { sendMail } from '@/lib/admin/mailer';
import { findValidResetToken, issueResetToken } from '@/lib/admin/passwordReset';
import { isEmail, isStrongPassword } from '@/lib/admin/validation';
import { allowRequest, clientIp, TOO_MANY_REQUESTS } from '@/lib/api/rateLimit';

export interface MemberResetState {
  error?: string;
  info?: string;
}

const SENT_MESSAGE =
  '入力されたメールアドレスが登録済みの場合、パスワード再設定用のメールを送りました。メールのリンクから1時間以内に再設定してください。';

// 同じ会員へ続けて送らない間隔
const RESEND_INTERVAL_MS = 60 * 1000;

/** 再設定用メールを送る（登録の有無にかかわらず同じ結果を返す） */
export async function sendMemberResetMailAction(
  _prev: MemberResetState,
  formData: FormData,
): Promise<MemberResetState> {
  const email = String(formData.get('email') ?? '').trim();
  if (!email || !isEmail(email)) return { error: 'メールアドレスを正しく入力してください。' };
  // 同じ接続元からの大量送信を防ぐ（10分に5回まで）
  if (!(await allowRequest(`reset-mail:${await clientIp()}`, 5, 10 * 60 * 1000))) return { error: TOO_MANY_REQUESTS };

  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  if (!user || user.role !== 'MEMBER' || user.status !== 'ACTIVE') return { info: SENT_MESSAGE };

  const recent = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_INTERVAL_MS) } },
    select: { id: true },
  });
  if (recent) return { info: SENT_MESSAGE };

  const base = await appBaseUrl();
  if (!base) {
    console.error('[password-reset] NEXTAUTH_URL が未設定のため、再設定メールを送れません');
    return { info: SENT_MESSAGE };
  }

  const token = await issueResetToken(user.id);
  try {
    await sendMail({
      to: user.email,
      subject: '【HAL CINEMA】パスワード再設定のご案内',
      text: `${user.name} 様\n\n次のリンクから新しいパスワードを設定してください。\nリンクの有効期限は1時間です。\n\n${base}/password-reset?token=${token}\n\nお心当たりがない場合は、このメールを破棄してください。パスワードは変更されません。`,
    });
  } catch (e) {
    console.error('[password-reset] 再設定メールの送信に失敗しました', e);
  }
  return { info: SENT_MESSAGE };
}

/** 新しいパスワードを設定し、ログイン画面へ移る */
export async function setMemberPasswordAction(
  _prev: MemberResetState,
  formData: FormData,
): Promise<MemberResetState> {
  const token = String(formData.get('token') ?? '');
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  if (!isStrongPassword(password)) return { error: 'パスワードは英字と数字を含む8文字以上で入力してください。' };
  if (password !== confirm) return { error: 'パスワードが一致しません。' };

  const row = await findValidResetToken(token);
  const user = row ? await prisma.user.findUnique({ where: { id: row.userId }, select: { role: true, status: true } }) : null;
  if (!row || user?.role !== 'MEMBER' || user.status !== 'ACTIVE') {
    return { error: 'リンクの有効期限が切れているか、すでに使われています。もう一度再設定用メールを送ってください。' };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  redirect('/login?reset=done');
}
