'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import Field from '@/components/admin/Field';
import PasswordInput from '@/components/admin/PasswordInput';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { isEmail, isStrongPassword } from '@/lib/admin/validation';
import { sendResetMailAction, setPasswordAction, type ResetState } from './actions';

/** ログイン画面へ戻るリンク */
function BackLink() {
  return (
    <div className="adm-auth__foot">
      <Link href={adminRoutes.login()} className="adm-link">
        ログインに戻る
      </Link>
    </div>
  );
}

/** 状態1：メールアドレスを入力して再設定用メールを送る */
export function SendMailForm({ initialError }: { initialError?: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(sendResetMailAction, {});
  const [clientError, setClientError] = useState<string>();
  const emailError = clientError ?? state.fieldErrors?.email;
  const topError = state.error ?? initialError;
  const top = state.info ? <Message kind="info" text={state.info} /> : topError ? <Message kind="error" text={topError} /> : null;

  return (
    <form
      className="adm-auth__form"
      action={action}
      noValidate
      onSubmit={(e) => {
        const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
        const err = !email ? msg('E0001', 'メールアドレス') : !isEmail(email) ? msg('E0003', 'メールアドレス') : undefined;
        setClientError(err);
        if (err) e.preventDefault();
      }}
    >
      {top}
      <p className="adm-muted" style={{ margin: 0, fontSize: 13 }}>
        登録しているメールアドレスを入力してください。パスワード再設定用のリンクを送ります。
      </p>
      <Field label="メールアドレス" htmlFor="txtEmail" required error={emailError}>
        <input id="txtEmail" name="email" type="email" className="adm-input" maxLength={255} autoComplete="email" aria-invalid={!!emailError} />
      </Field>
      <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
        送信
      </button>
      <BackLink />
    </form>
  );
}

/** 状態2：メールのリンクから開き、新しいパスワードを設定する */
export function SetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(setPasswordAction, {});
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const errors = { ...state.fieldErrors, ...clientErrors };

  return (
    <form
      className="adm-auth__form"
      action={action}
      noValidate
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        const password = String(fd.get('password') ?? '');
        const confirm = String(fd.get('confirm') ?? '');
        const next: Record<string, string> = {};
        if (!password) next.password = msg('E0001', '新しいパスワード');
        else if (!isStrongPassword(password)) next.password = msg('E0003', '新しいパスワード');
        if (!confirm) next.confirm = msg('E0001', '新しいパスワード(確認)');
        else if (!next.password && password !== confirm) next.confirm = msg('E0103');
        setClientErrors(next);
        if (Object.keys(next).length) e.preventDefault();
      }}
    >
      {state.error && <Message kind="error" text={state.error} />}
      <input type="hidden" name="token" value={token} />
      <Field label="新しいパスワード" htmlFor="pwdNew" required error={errors.password} hint="8文字以上で、英字と数字を両方含めてください">
        <PasswordInput id="pwdNew" name="password" autoComplete="new-password" aria-invalid={!!errors.password} />
      </Field>
      <Field label="新しいパスワード(確認)" htmlFor="pwdNewConfirm" required error={errors.confirm}>
        <PasswordInput id="pwdNewConfirm" name="confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} />
      </Field>
      <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
        設定
      </button>
      <BackLink />
    </form>
  );
}
