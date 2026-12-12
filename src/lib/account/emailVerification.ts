import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';
import { hashToken } from '@/lib/admin/passwordReset';

// 確認リンクの有効期限（24時間）
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
// 再送の間隔（1分）
const RESEND_INTERVAL_MS = 60 * 1000;

/** VerificationToken の identifier（Auth.js の用途と混ざらないよう接頭辞を付ける） */
function identifierOf(email: string): string {
  return `verify:${email.trim().toLowerCase()}`;
}

/** 確認メールの件名と本文を作る */
export function buildVerificationMail(name: string, link: string) {
  return {
    subject: '【HAL CINEMA】メールアドレスの確認',
    text: [
      `${name} 様`,
      '',
      'HAL CINEMA への会員登録ありがとうございます。',
      '次のリンクを開いて、メールアドレスの確認を完了してください。確認が済むとログインできます。',
      'リンクの有効期限は24時間です。',
      '',
      link,
      '',
      'お心当たりがない場合は、このメールを破棄してください。',
      '',
      'HAL CINEMA',
    ].join('\n'),
  };
}

/** 確認待ちにして確認メールを送る（送れたら true。URL が決まらないときは確認待ちにしない） */
export async function startEmailVerification(email: string, name: string, baseUrl: string | null): Promise<boolean> {
  if (!baseUrl) {
    console.error('[email-verify] NEXTAUTH_URL が未設定のため、確認メールを送れません');
    return false;
  }
  const identifier = identifierOf(email);
  const token = randomBytes(32).toString('hex');
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: { identifier, token: hashToken(token), expires: new Date(Date.now() + VERIFY_TTL_MS) },
    }),
  ]);
  const { subject, text } = buildVerificationMail(name, `${baseUrl}/signup/verify?token=${token}`);
  await sendMail({ to: email, subject, text });
  return true;
}

/** メールアドレスの確認が済んでいないか（確認待ちの印が残っているか） */
export async function isVerificationPending(email: string): Promise<boolean> {
  return (await prisma.verificationToken.count({ where: { identifier: identifierOf(email) } })) > 0;
}

/** 確認メールを送り直す（確認待ちの会員だけ。短い間隔での連続送信はしない） */
export async function resendEmailVerification(email: string, baseUrl: string | null): Promise<void> {
  const row = await prisma.verificationToken.findFirst({ where: { identifier: identifierOf(email) } });
  if (!row) return;
  const issuedAt = row.expires.getTime() - VERIFY_TTL_MS;
  if (Date.now() - issuedAt < RESEND_INTERVAL_MS) return;
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, role: 'MEMBER' },
    select: { email: true, name: true },
  });
  if (user) await startEmailVerification(user.email, user.name, baseUrl);
}

/** 確認リンクのトークンを使って確認を完了する */
export async function completeEmailVerification(token: string): Promise<'ok' | 'expired' | 'invalid'> {
  if (!/^[a-f0-9]{64}$/.test(token)) return 'invalid';
  const row = await prisma.verificationToken.findFirst({
    where: { token: hashToken(token), identifier: { startsWith: 'verify:' } },
  });
  if (!row) return 'invalid';
  if (row.expires < new Date()) return 'expired';

  const email = row.identifier.slice('verify:'.length);
  await prisma.$transaction([
    prisma.user.updateMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      data: { emailVerified: new Date() },
    }),
    prisma.verificationToken.deleteMany({ where: { identifier: row.identifier } }),
  ]);
  return 'ok';
}
