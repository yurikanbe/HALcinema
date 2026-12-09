'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import Field from '@/components/admin/Field';
import PasswordInput from '@/components/admin/PasswordInput';
import { Message } from '@/components/admin/Message';
import { msg, type MessageId } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { isEmail } from '@/lib/admin/validation';
import { loginAction, type LoginState } from './actions';

/** 管理画面のログインフォーム */
export default function LoginForm({ flash }: { flash: MessageId | null }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [clientErrors, setClientErrors] = useState<LoginState['fieldErrors']>({});
  const emailRef = useRef<HTMLInputElement>(null);

  // 初期表示：メールアドレスにフォーカス
  useEffect(() => emailRef.current?.focus(), []);

  const errors = { ...state.fieldErrors, ...clientErrors };

  return (
    <form
      className="adm-auth__form"
      action={action}
      noValidate
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        const email = String(fd.get('email') ?? '').trim();
        const password = String(fd.get('password') ?? '');
        const next: LoginState['fieldErrors'] = {};
        if (!email) next.email = msg('E0001', 'メールアドレス');
        else if (!isEmail(email)) next.email = msg('E0003', 'メールアドレス');
        if (!password) next.password = msg('E0001', 'パスワード');
        setClientErrors(next);
        if (next.email || next.password) e.preventDefault();
      }}
    >
      {state.error ? <Message kind="error" text={state.error} /> : flash ? <Message id={flash} /> : null}

      <Field label="メールアドレス" htmlFor="txtEmail" required error={errors.email}>
        <input
          ref={emailRef}
          id="txtEmail"
          name="email"
          type="email"
          className="adm-input"
          autoComplete="username"
          maxLength={255}
          defaultValue={state.email}
          aria-invalid={!!errors.email}
        />
      </Field>
      <Field label="パスワード" htmlFor="pwdPassword" required error={errors.password}>
        <PasswordInput id="pwdPassword" name="password" autoComplete="current-password" aria-invalid={!!errors.password} />
      </Field>

      <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
        {pending ? 'ログイン中…' : 'ログイン'}
      </button>
      <div className="adm-auth__foot">
        <Link href={adminRoutes.passwordReset()} className="adm-link">
          パスワードを忘れた方
        </Link>
      </div>
    </form>
  );
}
