'use client';

import { useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { createFacility, deleteFacility, updateFacility } from './actions';
import { FACILITY_CATEGORIES, FACILITY_STATUSES, statusOf } from './constants';
import { FACILITY_NOTE_MAX, FACILITY_TEXT_MAX, INSPECTION_INTERVAL_MAX, validateFacility, type FacilityInput } from './validation';

/** 30 設備登録・編集のフォーム。スクリーンを選ばないものは共用部（設置場所を入力） */
export default function FacilityForm({
  mode,
  facilityId,
  screens,
  initial,
}: {
  mode: 'create' | 'edit';
  facilityId?: string;
  screens: { id: string; name: string }[];
  initial: FacilityInput;
}) {
  const { setDirty } = useUnsavedGuard();
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<FacilityInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力値を1項目更新する */
  const set = (key: keyof FacilityInput, value: string) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  /** 入力チェックのうえ保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateFacility(v, undefined, { editing: mode === 'edit' });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createFacility(v) : await updateFacility(facilityId!, v);
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', `設備「${initial.name}」と点検・故障の記録`), { danger: true, okLabel: '削除' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await deleteFacility(facilityId!);
      setErrors(result.errors);
    });
  };

  /** 文字の入力欄 */
  const text = (key: keyof FacilityInput, label: string, opts: { required?: boolean; hint?: string; max?: number } = {}) => (
    <Field label={label} htmlFor={key} required={opts.required} error={errors[key]} hint={opts.hint}>
      <input
        id={key}
        className="adm-input"
        value={v[key]}
        maxLength={opts.max ?? FACILITY_TEXT_MAX}
        aria-invalid={!!errors[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  );

  /** 日付の入力欄 */
  const date = (key: keyof FacilityInput, label: string, hint?: string) => (
    <Field label={label} htmlFor={key} error={errors[key]} hint={hint}>
      <input id={key} type="date" className="adm-input" value={v[key]} aria-invalid={!!errors[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        {text('name', '設備名', { required: true, hint: '例：4K レーザー映写機、客席用空調' })}

        <Field label="種類" htmlFor="category" required error={errors.category}>
          <select id="category" className="adm-select" value={v.category} aria-invalid={!!errors.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">選択してください</option>
            {FACILITY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="スクリーン" htmlFor="screenId" error={errors.screenId} hint="ロビーや売店など、スクリーンの外にあるものは「共用部」にします。">
          <select id="screenId" className="adm-select" value={v.screenId} aria-invalid={!!errors.screenId} onChange={(e) => set('screenId', e.target.value)}>
            <option value="">共用部</option>
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        {text('location', '設置場所', { required: !v.screenId, hint: '例：映写室、ロビー、売店厨房' })}
        {text('manufacturer', 'メーカー')}
        {text('modelNumber', '型番')}

        {mode === 'create' ? (
          <Field label="状態" required error={errors.status}>
            <div className="adm-choices" role="radiogroup" aria-label="状態">
              {FACILITY_STATUSES.map((s) => (
                <label key={s.value} className="adm-choice">
                  <input type="radio" name="status" checked={v.status === s.value} onChange={() => set('status', s.value)} />
                  {s.label}
                </label>
              ))}
            </div>
          </Field>
        ) : (
          <Field label="状態" hint="状態は、設備詳細で点検・修理・故障を記録すると変わります。">
            <div>
              <span className={`adm-badge ${statusOf(v.status).badge}`}>{statusOf(v.status).label}</span>
            </div>
          </Field>
        )}
        {date('installedOn', '設置日')}

        <Field
          label="点検の間隔（日）"
          htmlFor="inspectionIntervalDays"
          error={errors.inspectionIntervalDays}
          hint="前回の点検日にこの日数を足した日が、次の点検日になります。"
        >
          <input
            id="inspectionIntervalDays"
            type="number"
            min={1}
            max={INSPECTION_INTERVAL_MAX}
            className="adm-input"
            value={v.inspectionIntervalDays}
            aria-invalid={!!errors.inspectionIntervalDays}
            onChange={(e) => set('inspectionIntervalDays', e.target.value)}
          />
        </Field>
        {mode === 'create' ? (
          date('lastInspectedOn', '前回の点検日', '設備詳細で点検を記録すると、自動で更新されます。')
        ) : (
          <Field label="前回の点検日" hint="設備詳細で点検を記録すると、自動で更新されます。">
            <span>{v.lastInspectedOn ? v.lastInspectedOn.replaceAll('-', '/') : '—'}</span>
          </Field>
        )}

        <Field label="メモ" htmlFor="note" error={errors.note} className="adm-span-all">
          <textarea id="note" className="adm-textarea" rows={4} maxLength={FACILITY_NOTE_MAX} value={v.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={mode === 'edit' ? adminRoutes.facilityDetail(facilityId!) : adminRoutes.facilities()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
