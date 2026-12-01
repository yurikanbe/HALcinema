import type { Metadata } from 'next';
import { msg } from '@/lib/admin/messages';
import { findValidResetToken } from '@/lib/admin/passwordReset';
import { SendMailForm, SetPasswordForm } from './ResetForms';

export const metadata: Metadata = { title: 'パスワード再設定' };

/**
 * 02 パスワード再設定
 * トークンがなければ状態1、有効なトークンがあれば状態2。期限切れは E0104 を出して状態1に戻す。
 */
export default async function PasswordResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const valid = token ? await findValidResetToken(token) : null;

  return (
    <main className="adm-auth">
      <div className="adm-auth__card">
        <p className="adm-auth__brand">HAL CINEMA 管理</p>
        <h1 className="adm-auth__title">パスワード再設定</h1>
        {token && valid ? <SetPasswordForm token={token} /> : <SendMailForm initialError={token ? msg('E0104') : undefined} />}
      </div>
    </main>
  );
}
