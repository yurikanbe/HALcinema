'use client';

import { useState, useTransition } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { updatePriceSettings } from './actions';
import { PRICE_FIELDS, validatePrices, type PriceInput, type PriceKey } from './validation';

/** 21 料金設定のフォーム。保存は W0082 で確認し、保存後は画面に留まる（I0001） */
export default function PricingForm({
  initial,
  defaults,
  updatedAt,
  updatedBy,
}: {
  initial: PriceInput;
  defaults: Record<PriceKey, number>;
  updatedAt: string;
  updatedBy: string | null;
}) {
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<PriceInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(updatedAt);

  const isDefault = PRICE_FIELDS.every(({ key }) => values[key] === String(defaults[key]));

  /** 入力欄を既定値に戻す（保存は「保存」ボタンで行う） */
  const onResetToDefault = () => {
    setValues(
      Object.fromEntries(PRICE_FIELDS.map(({ key }) => [key, String(defaults[key])])) as PriceInput,
    );
    setErrors({});
    setSaved(false);
    setDirty(true);
  };

  /** 確認のうえ料金設定を保存する */
  const onSave = async () => {
    const found = validatePrices(values);
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length > 0) return;
    if (!(await confirm(msg('W0082')))) return;

    setDirty(false);
    startTransition(async () => {
      const result = await updatePriceSettings(values);
      if ('errors' in result) {
        setErrors(result.errors);
        setDirty(true);
        return;
      }
      setLastUpdated(result.updatedAt);
      setSaved(true);
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
      noValidate
    >
      {saved && <Message id="I0001" onClose={() => setSaved(false)} />}
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <p className="adm-hint" style={{ marginBottom: 14 }}>
        料金設定は新しい予約から適用されます。最終更新：{formatDateTime(new Date(lastUpdated))}
        {updatedBy ? `（${updatedBy}）` : ''}
      </p>

      <div className="adm-form-grid adm-form-grid--2">
        {PRICE_FIELDS.map(({ key, label }) => (
          <Field key={key} label={label} htmlFor={key} required error={errors[key]} hint={`半角数字・5桁まで（円）。既定値 ${defaults[key].toLocaleString()}円`}>
            <input
              id={key}
              className="adm-input"
              inputMode="numeric"
              maxLength={6}
              value={values[key]}
              aria-invalid={!!errors[key]}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, [key]: e.target.value }));
                setSaved(false);
                setDirty(true);
              }}
            />
          </Field>
        ))}
      </div>

      <div className="adm-savebar">
        <button type="button" className="adm-btn" onClick={onResetToDefault} disabled={pending || isDefault}>
          既定値に戻す
        </button>
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.dashboard()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
