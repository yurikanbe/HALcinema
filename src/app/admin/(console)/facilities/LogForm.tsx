'use client';

import { useState, useTransition, type FormEvent } from 'react';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { addFacilityLog } from './actions';
import { FACILITY_LOG_KINDS, FACILITY_STATUSES } from './constants';
import { FACILITY_NOTE_MAX, validateFacilityLog, type FacilityLogInput } from './validation';

/** 記録の種類から、記録後の状態の初期値を決める（故障なら故障、修理・点検なら正常） */
function defaultStatusFor(kind: string, current: string): string {
  if (kind === 'TROUBLE') return 'BROKEN';
  if (kind === 'REPAIR' || kind === 'INSPECTION') return 'OPERATIONAL';
  return current;
}

/** 31 設備詳細の「点検・故障を記録」フォーム */
export default function LogForm({ facilityId, currentStatus, today }: { facilityId: string; currentStatus: string; today: string }) {
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<FacilityLogInput>({ kind: 'INSPECTION', performedOn: today, statusAfter: 'OPERATIONAL', summary: '' });
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力値を1項目更新する（種類を変えたら記録後の状態も合わせる） */
  const set = (key: keyof FacilityLogInput, value: string) =>
    setV((prev) => ({ ...prev, [key]: value, ...(key === 'kind' ? { statusAfter: defaultStatusFor(value, currentStatus) } : {}) }));

  /** 入力チェックのうえ記録する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateFacilityLog(v);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    startTransition(async () => {
      const result = await addFacilityLog(facilityId, v);
      setErrors(result.errors);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="adm-card">
      <h2 className="adm-section-title">点検・故障を記録</h2>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}
      <div className="adm-form-grid adm-form-grid--2">
        <Field label="記録の種類" required error={errors.kind}>
          <div className="adm-choices" role="radiogroup" aria-label="記録の種類">
            {FACILITY_LOG_KINDS.map((k) => (
              <label key={k.value} className="adm-choice">
                <input type="radio" name="kind" checked={v.kind === k.value} onChange={() => set('kind', k.value)} />
                {k.label}
              </label>
            ))}
          </div>
        </Field>
        <Field label="実施日" htmlFor="performedOn" required error={errors.performedOn}>
          <input id="performedOn" type="date" className="adm-input" max={today} value={v.performedOn} onChange={(e) => set('performedOn', e.target.value)} />
        </Field>
        <Field label="記録後の状態" required error={errors.statusAfter}>
          <div className="adm-choices" role="radiogroup" aria-label="記録後の状態">
            {FACILITY_STATUSES.map((s) => (
              <label key={s.value} className="adm-choice">
                <input type="radio" name="statusAfter" checked={v.statusAfter === s.value} onChange={() => set('statusAfter', s.value)} />
                {s.label}
              </label>
            ))}
          </div>
        </Field>
        <Field label="内容" htmlFor="summary" required error={errors.summary} className="adm-span-all">
          <textarea
            id="summary"
            className="adm-textarea"
            rows={3}
            maxLength={FACILITY_NOTE_MAX}
            value={v.summary}
            placeholder="例：ランプの輝度を確認。異常なし。"
            aria-invalid={!!errors.summary}
            onChange={(e) => set('summary', e.target.value)}
          />
        </Field>
      </div>
      <div className="adm-actions" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
          記録する
        </button>
      </div>
    </form>
  );
}
