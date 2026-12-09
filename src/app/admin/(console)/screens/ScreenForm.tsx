'use client';

import { useRef, useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import Field from '@/components/admin/Field';
import ImagePicker from '@/components/admin/ImagePicker';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { isAcceptedImage, type FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { updateScreen } from './actions';
import { AREA_NAME_MAX, MAX_PREVIEW_AREAS, areaKey, validateScreen } from './validation';

const PREVIEW_MAX_BYTES = 5 * 1024 * 1024;

interface AreaRow {
  /** 行の識別（並びが変わっても画像の選択が混ざらないようにする） */
  key: number;
  name: string;
  /** 登録済みの画像 */
  url: string | null;
  /** 新しく選んだ画像 */
  file: File | null;
  /** 選んだ画像が形式・サイズの条件を満たさない */
  invalid: boolean;
}

/** 12 スクリーン編集のフォーム。名前・種類・座席数は表示のみ。状態と視点プレビューを編集する */
export default function ScreenForm({
  screenId,
  info,
  initialStatus,
  initialAreas,
}: {
  screenId: string;
  info: { name: string; typeLabel: string; seatCount: number };
  initialStatus: 'ACTIVE' | 'SUSPENDED';
  initialAreas: { name: string; url: string }[];
}) {
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const nextKey = useRef(initialAreas.length);

  const [status, setStatus] = useState<string>(initialStatus);
  const [areas, setAreas] = useState<AreaRow[]>(initialAreas.map((a, i) => ({ key: i, name: a.name, url: a.url, file: null, invalid: false })));
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 入力途中の印を付ける */
  const touch = () => setDirty(true);
  /** 視点プレビューの区域を1つ更新する */
  const update = (key: number, patch: Partial<AreaRow>) => {
    setAreas((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    touch();
  };

  /** 視点プレビューの区域を追加する */
  const addArea = () => {
    // 10件を超えるときは追加せず E0044 を表示する
    if (areas.length >= MAX_PREVIEW_AREAS) {
      setErrors((prev) => ({ ...prev, areas: msg('E0044', MAX_PREVIEW_AREAS) }));
      return;
    }
    setErrors((prev) => ({ ...prev, areas: '' }));
    setAreas((rows) => [...rows, { key: nextKey.current++, name: '', url: null, file: null, invalid: false }]);
    touch();
  };

  /** 入力チェックのうえ確認して保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateScreen({
      status,
      areas: areas.map((a) => ({ name: a.name, hasImage: !!a.file || !!a.url, imageInvalid: a.invalid })),
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const fd = new FormData();
    fd.set('status', status);
    fd.set('areaCount', String(areas.length));
    areas.forEach((a, i) => {
      fd.set(`name_${i}`, a.name);
      if (a.url) fd.set(`url_${i}`, a.url);
      if (a.file) fd.set(`file_${i}`, a.file);
    });

    setDirty(false);
    startTransition(async () => {
      const result = await updateScreen(screenId, fd);
      // 成功すると一覧へ移動する。ここに来るのは E0042 などのとき
      setErrors(result.errors);
      setDirty(true);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-stack">
        <dl className="adm-dl adm-panel">
          <dt>スクリーン名</dt>
          <dd>{info.name}</dd>
          <dt>種類</dt>
          <dd>{info.typeLabel}</dd>
          <dt>座席数</dt>
          <dd>{info.seatCount}席</dd>
        </dl>

        <Field label="状態" required error={errors.status}>
          <div className="adm-choices" role="radiogroup" aria-label="状態">
            {[
              ['ACTIVE', '稼働中'],
              ['SUSPENDED', '停止'],
            ].map(([value, label]) => (
              <label key={value} className="adm-choice">
                <input
                  type="radio"
                  name="status"
                  value={value}
                  checked={status === value}
                  onChange={() => {
                    setStatus(value);
                    touch();
                  }}
                />
                {label}
              </label>
            ))}
          </div>
        </Field>

        <section>
          <h2 className="adm-section-title">視点プレビュー（最大{MAX_PREVIEW_AREAS}件）</h2>
          <p className="adm-hint">座席エリアごとの見え方の画像です。予約サイトでは表示されません。行を削除しても、保存するまで確定しません。</p>
          {errors.areas && <Message kind="error" text={errors.areas} />}

          <div className="adm-stack" style={{ marginTop: 12 }}>
            {areas.map((a, i) => (
              <div key={a.key} className="adm-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 220px' }}>
                  <Field label={`エリア名（${i + 1}）`} htmlFor={`area-name-${a.key}`} required error={errors[areaKey(i, 'name')]}>
                    <input
                      id={`area-name-${a.key}`}
                      className="adm-input"
                      value={a.name}
                      aria-invalid={!!errors[areaKey(i, 'name')]}
                      placeholder={`${AREA_NAME_MAX}文字以内`}
                      onChange={(e) => update(a.key, { name: e.target.value })}
                    />
                  </Field>
                </div>
                <div style={{ flex: '1 1 220px' }}>
                  <Field label="エリア画像" htmlFor={`area-image-${a.key}`} required error={errors[areaKey(i, 'image')]}>
                    <ImagePicker
                      id={`area-image-${a.key}`}
                      name={`area-image-${a.key}`}
                      shape="square"
                      currentUrl={a.url}
                      maxBytes={PREVIEW_MAX_BYTES}
                      invalid={!!errors[areaKey(i, 'image')]}
                      onSelect={(file) => {
                        if (file && !isAcceptedImage(file, PREVIEW_MAX_BYTES)) return;
                        update(a.key, { file, invalid: false });
                        setErrors((prev) => ({ ...prev, [areaKey(i, 'image')]: '' }));
                      }}
                      onInvalid={() => {
                        update(a.key, { invalid: true });
                        setErrors((prev) => ({ ...prev, [areaKey(i, 'image')]: msg('E0043') }));
                      }}
                    />
                  </Field>
                </div>
                <button
                  type="button"
                  className="adm-link adm-link--danger"
                  aria-label={`エリア${i + 1}を削除`}
                  onClick={() => {
                    setAreas((rows) => rows.filter((r) => r.key !== a.key));
                    setErrors({});
                    touch();
                  }}
                >
                  🗑 削除
                </button>
              </div>
            ))}
            {areas.length === 0 && <p className="adm-muted">視点プレビューは設定されていません。</p>}
            <div>
              <button type="button" className="adm-btn" onClick={addArea}>
                エリアを追加
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="adm-savebar">
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.screens()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
