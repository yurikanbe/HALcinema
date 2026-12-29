'use client';

import { useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { PERMISSION_GROUPS, togglePermission } from '@/lib/admin/permissions';
import { adminRoutes } from '@/lib/admin/routes';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { createRole, deleteRole, updateRole } from './actions';
import { ROLE_DESCRIPTION_MAX, ROLE_NAME_MAX, validateRole, type RoleInput } from './validation';

/** 33 ロール登録・編集のフォーム。権限は機能ごとにまとめて選ぶ */
export default function RoleForm({
  mode,
  roleId,
  initial,
  accountCount = 0,
}: {
  mode: 'create' | 'edit';
  roleId?: string;
  initial: RoleInput;
  accountCount?: number;
}) {
  const { setDirty } = useUnsavedGuard();
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<RoleInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力値を1項目更新する */
  const set = <K extends keyof RoleInput>(key: K, value: RoleInput[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  /** 入力チェックのうえ保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateRole(v);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createRole(v) : await updateRole(roleId!, v);
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', `ロール「${initial.name}」`), { danger: true, okLabel: '削除' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await deleteRole(roleId!);
      setErrors(result.errors);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}
      {mode === 'edit' && accountCount > 0 && (
        <Message kind="info" text={`このロールは${accountCount}件のアカウントに割り当てています。保存すると、その人たちの次の操作からすぐに効きます。`} />
      )}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="ロール名" htmlFor="name" required error={errors.name} hint="例：受付スタッフ、劇場マネージャー">
          <input id="name" className="adm-input" value={v.name} maxLength={ROLE_NAME_MAX} aria-invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="説明" htmlFor="description" error={errors.description}>
          <input
            id="description"
            className="adm-input"
            value={v.description}
            maxLength={ROLE_DESCRIPTION_MAX}
            aria-invalid={!!errors.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>

        <Field
          label="権限"
          required
          error={errors.permissions}
          className="adm-span-all"
          hint="編集する権限を付けると、見る権限も自動で付きます。アカウントとロールの管理は運営管理者だけができます。"
        >
          <div className="adm-perm-grid">
            {PERMISSION_GROUPS.map((group) => (
              <fieldset key={group.label} className="adm-perm-group">
                <legend>{group.label}</legend>
                {group.items.map((item) => (
                  <label key={item.key} className="adm-choice">
                    <input
                      type="checkbox"
                      checked={v.permissions.includes(item.key)}
                      onChange={(e) => set('permissions', togglePermission(v.permissions, item.key, e.target.checked))}
                    />
                    {item.label}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </Field>
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.roles()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
