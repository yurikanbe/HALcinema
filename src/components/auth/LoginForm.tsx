'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { resendVerificationAction } from '@/app/login/actions';
import BackButton from '@/components/ui/BackButton';
import shared from '@/styles/shared.module.css';
import s from './LoginForm.module.css';

interface LoginFormProps {
  callbackUrl?: string;
  notice?: string;
  initialError?: string;
}

/** 会員のログインフォーム */
export default function LoginForm({ callbackUrl, notice, initialError }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  /** 確認メールを送り直す */
  const handleResend = async () => {
    setResendState('sending');
    await resendVerificationAction(email);
    setResendState('sent');
  };

  /** ログインする */
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNeedsVerify(false);
    setResendState('idle');
    setIsSubmitting(true);

    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setNeedsVerify(result.code === 'unverified');
        setError(
          result.code === 'unverified'
            ? 'メールアドレスの確認が済んでいません。登録時にお送りしたメールのリンクを開いてください。'
            : result.code === 'locked'
            ? 'ログインに続けて失敗したため、しばらくログインできません。15分ほど待ってからお試しください。'
            : result.code === 'rate_limited'
              ? '短時間にログインが集中しています。しばらく待ってからお試しください。'
              : 'メールアドレスまたはパスワードが正しくありません。',
        );
        return;
      }

      router.push(callbackUrl ?? '/mypage');
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={s.formWrap}>
      <div className={s.backRow}>
        <BackButton className={s.backBtn} />
      </div>

      <form className={s.form} onSubmit={handleSubmit}>
        {error && <div className={s.error}>{error}</div>}
        {needsVerify && (
          <div className={s.info} role="status">
            {resendState === 'sent' ? (
              '確認メールを送り直しました。届くまで数分かかることがあります。'
            ) : (
              <button type="button" className={`${shared.btn} ${shared.btnOutline}`} onClick={handleResend} disabled={resendState === 'sending'}>
                {resendState === 'sending' ? '送信中' : '確認メールを再送する'}
              </button>
            )}
          </div>
        )}
        {!error && notice && <div className={s.info} role="status">{notice}</div>}

        <label className={s.field}>
          <span>メールアドレス</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>

        <label className={s.field}>
          <span>パスワード</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>

        <button type="submit" className={`${shared.btn} ${shared.btnSolid}`} disabled={isSubmitting}>
          {isSubmitting ? 'ログイン中' : 'ログイン'}
        </button>

        <p className={s.switchLink}>
          <Link href="/password-reset">パスワードを忘れた方</Link>
        </p>

        <p className={s.switchLink}>
          会員登録がまだの方は <Link href="/signup">こちら</Link>
        </p>
      </form>
    </div>
  );
}
