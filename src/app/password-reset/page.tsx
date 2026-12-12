import type { Metadata } from 'next';
import { NewPasswordForm, ResetMailForm } from '@/components/auth/PasswordResetForms';
import shared from '@/styles/shared.module.css';
import s from '../login/page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | パスワード再設定',
  robots: { index: false, follow: false },
};

/** パスワード再設定ページ（token があれば新しいパスワードの入力、なければメール送信） */
export default async function PasswordResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Password Reset</div>
        <h1 className={shared.pageHeroTitle}>パスワード再設定</h1>
        <p className={shared.pageHeroLead}>
          {token
            ? '新しいパスワードを入力してください。'
            : '登録しているメールアドレスを入力してください。パスワード再設定用のリンクをお送りします。'}
        </p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        {token ? <NewPasswordForm token={token} /> : <ResetMailForm />}
      </section>
    </>
  );
}
