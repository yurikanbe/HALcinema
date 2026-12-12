import type { Metadata } from 'next';
import LoginForm from '@/components/auth/LoginForm';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | ログイン',
};

/** ログインページ */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; reset?: string; verified?: string; changed?: string }>;
}) {
  const { callbackUrl, reset, verified, changed } = await searchParams;
  const notice =
    reset === 'done' || changed === '1'
      ? 'パスワードを変更しました。新しいパスワードでログインしてください。'
      : verified === 'ok'
        ? 'メールアドレスの確認が完了しました。ログインしてください。'
        : undefined;
  const verifyError =
    verified === 'expired'
      ? '確認リンクの有効期限が切れています。ログインすると、確認メールを送り直せます。'
      : verified === 'invalid'
        ? '確認リンクが正しくないか、すでに使われています。確認が済んでいればそのままログインできます。'
        : undefined;

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Member Login</div>
        <h1 className={shared.pageHeroTitle}>ログイン</h1>
        <p className={shared.pageHeroLead}>会員登録済みのメールアドレスとパスワードでログインしてください。</p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <LoginForm callbackUrl={callbackUrl} notice={notice} initialError={verifyError} />
      </section>
    </>
  );
}
