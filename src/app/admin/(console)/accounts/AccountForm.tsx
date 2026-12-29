'use client';

import Link from 'next/link';
import { useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import PasswordInput from '@/components/admin/PasswordInput';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { adminRoutes } from '@/lib/admin/routes';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { createAccount, updateAccount } from './actions';
import { ROLE_OPTIONS, STATUS_OPTIONS, validateAccount, type AccountInput } from './validation';

/** 23 アカウント登録・編集のフォーム。初期パスワードは新規のときだけ入力する */
export default function AccountForm({
  mode,
  accountId,
  roles,
  initial,
}: {
  mode: 'create' | 'edit';
  accountId?: string;
  /** 運営スタッフに割り当てられるロール */
  roles: { id: string; name: string }[];
  initial: AccountInput;
}) {
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<AccountInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力値を1項目更新する */
  const set = (key: keyof AccountInput, value: string) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  /** 入力チェックのうえ確認して保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateAccount(v, mode === 'create');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createAccount(v) : await updateAccount(accountId!, v);
      // 成功すると一覧へ移動する。ここに来るのはサーバー側のエラー（E0090・E0091・E0092 など）
      setErrors(result.errors);
      setDirty(true);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="名前" htmlFor="name" required error={errors.name}>
          <input id="name" className="adm-input" value={v.name} maxLength={50} aria-invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
        </Field>

        <Field label="メールアドレス" htmlFor="email" required error={errors.email} hint="ログインIDとして使います。">
          <input
            id="email"
            type="email"
            className="adm-input"
            value={v.email}
            maxLength={255}
            aria-invalid={!!errors.email}
            onChange={(e) => set('email', e.target.value)}
          />
        </Field>

        <Field label="権限" required error={errors.role}>
          <div className="adm-choices" role="radiogroup" aria-label="権限">
            {ROLE_OPTIONS.map((r) => (
              <label key={r.value} className="adm-choice">
                <input type="radio" name="role" checked={v.role === r.value} onChange={() => set('role', r.value)} />
                {r.label}
              </label>
            ))}
          </div>
        </Field>

        {v.role === 'STAFF' && (
          <Field
            label="ロール"
            htmlFor="staffRoleId"
            required
            error={errors.staffRoleId}
            hint={
              <>
                できる操作はロールで決まります。ロールは
                <Link className="adm-link" href={adminRoutes.roles()}>
                  ロール一覧
                </Link>
                で作れます。
              </>
            }
          >
            <select
              id="staffRoleId"
              className="adm-select"
              value={v.staffRoleId}
              aria-invalid={!!errors.staffRoleId}
              onChange={(e) => set('staffRoleId', e.target.value)}
            >
              <option value="">選択してください</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="状態" required error={errors.status} hint="使わなくなったアカウントは、削除ではなく「停止」にします。">
          <div className="adm-choices" role="radiogroup" aria-label="状態">
            {STATUS_OPTIONS.map((s) => (
              <label key={s.value} className="adm-choice">
                <input type="radio" name="status" checked={v.status === s.value} onChange={() => set('status', s.value)} />
                {s.label}
              </label>
            ))}
          </div>
        </Field>

        {mode === 'create' && (
          <Field label="初期パスワード" htmlFor="password" required error={errors.password} hint="8文字以上で、英字と数字を両方含めます。">
            <PasswordInput id="password" value={v.password} autoComplete="new-password" aria-invalid={!!errors.password} onChange={(e) => set('password', e.target.value)} />
          </Field>
        )}
      </div>

      <div className="adm-savebar">
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.accounts()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
