'use server';

import { AuthError } from 'next-auth';
import { signIn } from '@/lib/auth';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { isEmail } from '@/lib/admin/validation';

export interface LoginState {
  error?: string;
  fieldErrors?: { email?: string; password?: string };
  email?: string;
}

/** ログインボタン押下(onClickLogin)：入力チェック → ロックチェック → 認証 */
export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  const fieldErrors: LoginState['fieldErrors'] = {};
  if (!email) fieldErrors.email = msg('E0001', 'メールアドレス');
  else if (!isEmail(email)) fieldErrors.email = msg('E0003', 'メールアドレス');
  if (!password) fieldErrors.password = msg('E0001', 'パスワード');
  if (fieldErrors.email || fieldErrors.password) return { fieldErrors, email };

  try {
    await signIn('admin-credentials', { email, password, redirectTo: adminRoutes.dashboard() });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as AuthError & { code?: string }).code;
      const id = code === 'locked' ? 'E0102' : code === 'rate_limited' ? 'E0105' : 'E0101';
      return { error: msg(id), email };
    }
    throw error; // 成功時のリダイレクトはそのまま投げる
  }
}
