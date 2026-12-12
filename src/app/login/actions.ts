'use server';

import { isEmail } from '@/lib/admin/validation';
import { allowRequest, clientIp } from '@/lib/api/rateLimit';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { resendEmailVerification } from '@/lib/account/emailVerification';

/** 確認メールを送り直す（登録の有無が分からないよう、結果はいつも同じ） */
export async function resendVerificationAction(email: string): Promise<void> {
  const trimmed = email.trim();
  if (!isEmail(trimmed)) return;
  // 同じ接続元からの大量送信を防ぐ（10分に5回まで）
  if (!(await allowRequest(`verify-mail:${await clientIp()}`, 5, 10 * 60 * 1000))) return;
  try {
    await resendEmailVerification(trimmed, await appBaseUrl());
  } catch (error) {
    console.error('[email-verify] 確認メールの再送に失敗しました', error);
  }
}
