'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import {
  sendMemberResetMailAction,
  setMemberPasswordAction,
  type MemberResetState,
} from '@/app/password-reset/actions';
import shared from '@/styles/shared.module.css';
import s from './LoginForm.module.css';

/** メールアドレスを入力して再設定用メールを送るフォーム */
export function ResetMailForm() {
  const [state, action, pending] = useActionState<MemberResetState, FormData>(sendMemberResetMailAction, {});

  return (
    <div className={s.formWrap}>
      <form className={s.form} action={action}>
        {state.error && <div className={s.error}>{state.error}</div>}
        {state.info && <div className={s.info} role="status">{state.info}</div>}

        <label className={s.field}>
          <span>メールアドレス</span>
          <input type="email" name="email" required maxLength={255} autoComplete="email" />
        </label>

        <button type="submit" className={`${shared.btn} ${shared.btnSolid}`} disabled={pending}>
          {pending ? '送信中' : '再設定用メールを送る'}
        </button>

        <p className={s.switchLink}>
          <Link href="/login">ログインに戻る</Link>
        </p>
      </form>
    </div>
  );
}

/** メールのリンクから開き、新しいパスワードを設定するフォーム */
export function NewPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<MemberResetState, FormData>(setMemberPasswordAction, {});

  return (
    <div className={s.formWrap}>
      <form className={s.form} action={action}>
        {state.error && <div className={s.error}>{state.error}</div>}
        <input type="hidden" name="token" value={token} />

        <label className={s.field}>
          <span>新しいパスワード（英字と数字を含む8文字以上）</span>
          <input type="password" name="password" required minLength={8} autoComplete="new-password" />
        </label>

        <label className={s.field}>
          <span>新しいパスワード（確認）</span>
          <input type="password" name="confirm" required minLength={8} autoComplete="new-password" />
        </label>

        <button type="submit" className={`${shared.btn} ${shared.btnSolid}`} disabled={pending}>
          {pending ? '設定中' : 'パスワードを設定する'}
        </button>

        <p className={s.switchLink}>
          <Link href="/password-reset">再設定用メールを送り直す</Link>
        </p>
      </form>
    </div>
  );
}
