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
import { createSiteNews, deleteSiteNews, updateSiteNews } from './actions';
import {
  SITE_NEWS_BODY_MAX,
  SITE_NEWS_CATEGORIES,
  SITE_NEWS_TITLE_MAX,
  validateSiteNews,
  type SiteNewsInput,
} from './validation';

/** 公開のお知らせの登録・編集で共通のフォーム。編集のときだけ削除ボタンが出る */
export default function SiteNewsForm({ mode, newsId, initial }: { mode: 'create' | 'edit'; newsId?: string; initial: SiteNewsInput }) {
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<SiteNewsInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  /** 項目の値を変え、入力途中の印を付ける */
  const set = <K extends keyof SiteNewsInput>(key: K, value: SiteNewsInput[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  /** 入力チェックのうえ保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateSiteNews(v);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const fd = new FormData();
    fd.set('title', v.title);
    fd.set('category', v.category);
    fd.set('body', v.body);
    fd.set('visibility', v.visibility);
    fd.set('publishedAt', v.publishedAt);
    fd.set('featured', String(v.featured));

    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createSiteNews(fd) : await updateSiteNews(newsId!, fd);
      // 成功すると redirect されるので、ここに来るのはサーバー側のエラーのとき
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', 'お知らせ'), { danger: true, okLabel: '削除' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await deleteSiteNews(newsId!);
      setErrors(result.errors);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="タイトル" htmlFor="title" required error={errors.title} className="adm-span-all">
          <input
            id="title"
            className="adm-input"
            value={v.title}
            maxLength={SITE_NEWS_TITLE_MAX}
            aria-invalid={!!errors.title}
            onChange={(e) => set('title', e.target.value)}
          />
        </Field>

        <Field label="種類" required error={errors.category} className="adm-span-all">
          <div className="adm-choices">
            {SITE_NEWS_CATEGORIES.map((c) => (
              <label key={c.value} className="adm-choice">
                <input
                  type="radio"
                  name="category"
                  checked={v.category === c.value}
                  onChange={() => set('category', c.value)}
                />
                {c.label}
              </label>
            ))}
          </div>
        </Field>

        <Field
          label="本文"
          htmlFor="body"
          required
          error={errors.body}
          className="adm-span-all"
          hint="段落は空行で区切ります。最初の段落が一覧とバナーの要約になります。"
        >
          <textarea
            id="body"
            className="adm-textarea"
            rows={10}
            value={v.body}
            aria-invalid={!!errors.body}
            onChange={(e) => set('body', e.target.value)}
          />
          <span className="adm-hint" style={{ textAlign: 'right' }}>
            残り{SITE_NEWS_BODY_MAX - v.body.length}文字
          </span>
        </Field>

        <Field label="公開状態" required error={errors.visibility}>
          <div className="adm-choices">
            <label className="adm-choice">
              <input type="radio" name="visibility" checked={v.visibility === 'publish'} onChange={() => set('visibility', 'publish')} />
              公開する
            </label>
            <label className="adm-choice">
              <input type="radio" name="visibility" checked={v.visibility === 'draft'} onChange={() => set('visibility', 'draft')} />
              下書き
            </label>
          </div>
        </Field>

        <Field
          label="公開日時"
          htmlFor="publishedAt"
          required={v.visibility === 'publish'}
          error={errors.publishedAt}
          hint="先の日時にすると、その日時になってからサイトに出ます。"
        >
          <input
            id="publishedAt"
            type="datetime-local"
            className="adm-input"
            value={v.publishedAt}
            disabled={v.visibility !== 'publish'}
            aria-invalid={!!errors.publishedAt}
            onChange={(e) => set('publishedAt', e.target.value)}
          />
        </Field>

        <Field label="バナー" className="adm-span-all" hint="サイト上部のバナーに出すお知らせは1件だけです。ほかのお知らせのバナー表示は外れます。">
          <label className="adm-choice">
            <input type="checkbox" checked={v.featured} onChange={(e) => set('featured', e.target.checked)} />
            サイト上部のバナーに出す
          </label>
        </Field>
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.siteNews()}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
