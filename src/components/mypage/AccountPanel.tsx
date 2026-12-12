'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import shared from '@/styles/shared.module.css';
import { changePasswordAction, updateNameAction, type AccountFormState } from '@/app/mypage/account/actions';
import s from './AccountPanel.module.css';

/** 保存結果のメッセージ */
function FormMessage({ state }: { state: AccountFormState }) {
  if (state.error) {
    return (
      <p className={`${s.message} ${s.messageError}`} role="alert">
        {state.error}
      </p>
    );
  }
  if (state.info) {
    return (
      <p className={s.message} role="status">
        {state.info}
      </p>
    );
  }
  return null;
}

/** 会員情報の確認と、氏名・パスワードの変更 */
export default function AccountPanel({ name, email, memberId }: { name: string; email: string; memberId: string }) {
  const [nameState, nameAction, namePending] = useActionState(updateNameAction, {});
  const [passwordState, passwordAction, passwordPending] = useActionState(changePasswordAction, {});

  return (
    <div className={s.shell}>
      <div className={s.panel}>
        <div className={s.badge}>Member Profile</div>
        <div className={s.name}>{name}</div>
        <div className={s.meta}>会員番号: {memberId}</div>
        <dl className={s.summary}>
          <div>
            <dt>メールアドレス</dt>
            <dd>{email}</dd>
          </div>
        </dl>
        <p className={s.note}>
          メールアドレスはログインと予約確認メールに使います。変更をご希望の場合は
          <Link href="/mypage/faq">お問い合わせ</Link>ください。
        </p>
      </div>

      <div className={s.column}>
        <form className={s.panel} action={nameAction}>
          <div className={s.sectionTitle}>氏名の変更</div>
          <div className={s.form}>
            <label className={s.field}>
              <div className={s.fieldLabel}>氏名</div>
              <input className={s.input} type="text" name="name" defaultValue={name} maxLength={100} required autoComplete="name" />
              <div className={s.fieldHint}>電子チケットやメールの宛名に使います</div>
            </label>
          </div>
          <FormMessage state={nameState} />
          <div className={s.actions}>
            <button type="submit" className={`${shared.btn} ${shared.btnSolid}`} disabled={namePending}>
              {namePending ? '保存中…' : '氏名を保存'}
            </button>
          </div>
        </form>

        <form className={s.panel} action={passwordAction}>
          <div className={s.sectionTitle}>パスワードの変更</div>
          <div className={s.form}>
            <label className={s.field}>
              <div className={s.fieldLabel}>今のパスワード</div>
              <input className={s.input} type="password" name="current" required autoComplete="current-password" />
            </label>
            <label className={s.field}>
              <div className={s.fieldLabel}>新しいパスワード</div>
              <input className={s.input} type="password" name="next" required minLength={8} autoComplete="new-password" />
              <div className={s.fieldHint}>英字と数字を含む8文字以上</div>
            </label>
            <label className={s.field}>
              <div className={s.fieldLabel}>新しいパスワード（確認）</div>
              <input className={s.input} type="password" name="confirm" required minLength={8} autoComplete="new-password" />
            </label>
          </div>
          <FormMessage state={passwordState} />
          <p className={s.note}>変更すると、すべての端末でログアウトします。新しいパスワードでログインし直してください。</p>
          <div className={s.actions}>
            <button type="submit" className={`${shared.btn} ${shared.btnSolid}`} disabled={passwordPending}>
              {passwordPending ? '変更中…' : 'パスワードを変更'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
