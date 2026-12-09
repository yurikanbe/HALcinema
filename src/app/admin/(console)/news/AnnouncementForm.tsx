'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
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
import { countRecipientsAction, deleteAnnouncement, submitAnnouncement } from './actions';
import {
  BODY_MAX,
  TARGET_LABEL,
  TITLE_MAX,
  channelsLabel,
  validateAnnouncement,
  type AnnouncementInput,
  type AnnouncementTargetValue,
  type SubmitMode,
} from './validation';

/** 18 お知らせ作成・編集のフォーム（配信済みは閲覧のみ） */
export default function AnnouncementForm({
  announcementId,
  initial,
  status,
  readOnly,
  sentInfo,
  movies,
  creators,
}: {
  announcementId?: string;
  initial: AnnouncementInput;
  status?: 'DRAFT' | 'SCHEDULED' | 'SENT';
  readOnly: boolean;
  sentInfo?: { sentAt: string | null; recipientCount: number | null };
  movies: { id: string; title: string }[];
  creators: { id: string; name: string }[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const previewDialog = useRef<HTMLDialogElement>(null);

  const [v, setV] = useState<AnnouncementInput>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  const set = <K extends keyof AnnouncementInput>(key: K, value: AnnouncementInput[K]) => {
    setV((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setDirty(true);
  };

  /** 配信対象の指定がそろっているか */
  const targetReady = (x: AnnouncementInput) =>
    x.target === 'ALL_MEMBERS' || (x.target === 'CREATOR_FANS' && !!x.targetCreatorId) || (x.target === 'MOVIE_BOOKERS' && !!x.targetMovieId);

  // 配信対象を選ぶと、配信人数を自動で表示する
  useEffect(() => {
    const ready = targetReady({ target: v.target, targetCreatorId: v.targetCreatorId, targetMovieId: v.targetMovieId } as AnnouncementInput);
    if (!ready) {
      setCount(null);
      return;
    }
    let cancelled = false;
    countRecipientsAction(v.target, v.targetCreatorId, v.targetMovieId)
      .then((n) => !cancelled && setCount(n))
      .catch(() => !cancelled && setCount(null));
    return () => {
      cancelled = true;
    };
  }, [v.target, v.targetCreatorId, v.targetMovieId]);

  const disabled = readOnly || pending;

  /** お知らせを保存・配信する */
  const submit = async (mode: SubmitMode) => {
    // 通信の要らない入力チェックを先に行い、すぐに表示する（配信人数のチェック E0070 は後で）
    const early = validateAnnouncement(v, mode, new Date(), null);
    setErrors(early);
    if (Object.keys(early).length > 0) return;
    // 配信人数は、押した時点で数え直す（表示が追いついていなくても、確認の人数が正しくなるように）
    let current = count;
    if (mode !== 'draft' && targetReady(v)) {
      current = await countRecipientsAction(v.target, v.targetCreatorId, v.targetMovieId).catch(() => count);
      setCount(current);
    }
    const found = validateAnnouncement(v, mode, new Date(), current);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    // 配信する：W0072（配信人数・配信手段）で確認。配信後は取り消せない
    if (mode === 'send' && !(await confirm(msg('W0072', current ?? 0, channelsLabel(v)), { okLabel: '配信する' }))) return;

    setDirty(false);
    startTransition(async () => {
      const result = await submitAnnouncement(announcementId ?? null, v, mode);
      // 配信・予約は成功すると一覧へ移動する。ここに来るのは下書き保存の成功か、サーバー側のエラー
      if ('errors' in result) {
        setErrors(result.errors);
        setDirty(true);
        return;
      }
      if (announcementId) {
        setSaved(true);
        router.refresh();
      } else {
        router.replace(`${adminRoutes.newsEdit(result.id)}?msg=I0001`);
      }
    });
  };

  /** 確認のうえお知らせを削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', 'お知らせ'), { danger: true, okLabel: '削除' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await deleteAnnouncement(announcementId!);
      setErrors(result.errors);
    });
  };

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate>
      {readOnly && (
        <Message
          kind="info"
          text={
            status === 'SENT'
              ? `配信済みです（${sentInfo?.sentAt ? formatDateTime(new Date(sentInfo.sentAt)) : '—'}・${sentInfo?.recipientCount ?? 0}名）。変更できません。`
              : '配信時刻を過ぎているため、変更できません。'
          }
        />
      )}
      {saved && <Message id="I0001" onClose={() => setSaved(false)} />}
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="タイトル" htmlFor="title" required error={errors.title} className="adm-span-all">
          <input
            id="title"
            className="adm-input"
            value={v.title}
            disabled={disabled}
            aria-invalid={!!errors.title}
            onChange={(e) => set('title', e.target.value)}
          />
          <span className="adm-hint" style={{ textAlign: 'right' }}>
            残り{TITLE_MAX - v.title.length}文字
          </span>
        </Field>

        <Field label="本文" htmlFor="body" required error={errors.body} hint="改行のみ使えます（文字の装飾はできません）。" className="adm-span-all">
          <textarea
            id="body"
            className="adm-textarea"
            rows={8}
            value={v.body}
            disabled={disabled}
            aria-invalid={!!errors.body}
            onChange={(e) => set('body', e.target.value)}
          />
          <span className="adm-hint" style={{ textAlign: 'right' }}>
            残り{BODY_MAX - v.body.length}文字
          </span>
        </Field>

        <Field label="関連映画" htmlFor="relatedMovieId" hint="お知らせに関連づける作品です。通知にリンクは付きません。" className="adm-span-all">
          <select id="relatedMovieId" className="adm-select" value={v.relatedMovieId} disabled={disabled} onChange={(e) => set('relatedMovieId', e.target.value)}>
            <option value="">なし</option>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>

        <Field label="配信対象" required className="adm-span-all">
          <div className="adm-choices" role="radiogroup" aria-label="配信対象">
            {(Object.keys(TARGET_LABEL) as AnnouncementTargetValue[]).map((t) => (
              <label key={t} className="adm-choice">
                <input type="radio" name="target" checked={v.target === t} disabled={disabled} onChange={() => set('target', t)} />
                {TARGET_LABEL[t]}
              </label>
            ))}
          </div>
        </Field>

        {v.target === 'CREATOR_FANS' && (
          <Field label="対象の人物" htmlFor="targetCreatorId" required error={errors.targetCreatorId}>
            <select
              id="targetCreatorId"
              className="adm-select"
              value={v.targetCreatorId}
              disabled={disabled}
              aria-invalid={!!errors.targetCreatorId}
              onChange={(e) => set('targetCreatorId', e.target.value)}
            >
              <option value="">選択してください</option>
              {creators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {v.target === 'MOVIE_BOOKERS' && (
          <Field label="対象の映画" htmlFor="targetMovieId" required error={errors.targetMovieId}>
            <select
              id="targetMovieId"
              className="adm-select"
              value={v.targetMovieId}
              disabled={disabled}
              aria-invalid={!!errors.targetMovieId}
              onChange={(e) => set('targetMovieId', e.target.value)}
            >
              <option value="">選択してください</option>
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="配信人数" error={errors.recipients}>
          <output id="recipient-count" style={{ fontWeight: 600 }}>
            {readOnly && status === 'SENT' ? `${sentInfo?.recipientCount ?? 0}名` : count === null ? '—（配信対象を選ぶと表示されます）' : `${count}名`}
          </output>
        </Field>

        <Field label="配信手段" required error={errors.channels} className="adm-span-all">
          <div className="adm-choices">
            <label className="adm-choice">
              <input type="checkbox" checked={v.sendInApp} disabled={disabled} onChange={(e) => set('sendInApp', e.target.checked)} />
              アプリ内通知
            </label>
            <label className="adm-choice">
              <input type="checkbox" checked={v.sendEmail} disabled={disabled} onChange={(e) => set('sendEmail', e.target.checked)} />
              メール
            </label>
          </div>
        </Field>

        <Field label="配信タイミング" required className="adm-span-all">
          <div className="adm-choices" role="radiogroup" aria-label="配信タイミング">
            <label className="adm-choice">
              <input type="radio" name="timing" checked={v.timing === 'now'} disabled={disabled} onChange={() => set('timing', 'now')} />
              今すぐ
            </label>
            <label className="adm-choice">
              <input type="radio" name="timing" checked={v.timing === 'schedule'} disabled={disabled} onChange={() => set('timing', 'schedule')} />
              日時を指定
            </label>
          </div>
        </Field>

        {v.timing === 'schedule' && (
          <Field label="配信日時" htmlFor="scheduledAt" required error={errors.scheduledAt} hint="現在より後の日時を、5分刻みで指定します。">
            <input
              id="scheduledAt"
              type="datetime-local"
              step={300}
              className="adm-input"
              value={v.scheduledAt}
              disabled={disabled}
              aria-invalid={!!errors.scheduledAt}
              onChange={(e) => set('scheduledAt', e.target.value)}
            />
          </Field>
        )}
      </div>

      <div className="adm-savebar">
        {announcementId && !readOnly && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.news()}>{readOnly ? '一覧へ戻る' : 'キャンセル'}</CancelLink>
          <button type="button" className="adm-btn" onClick={() => previewDialog.current?.showModal()}>
            プレビュー
          </button>
          {!readOnly && (
            <>
              <button type="button" className="adm-btn" disabled={pending} onClick={() => submit('draft')}>
                下書き保存
              </button>
              <button type="button" className="adm-btn adm-btn--primary" disabled={pending} onClick={() => submit(v.timing === 'schedule' ? 'schedule' : 'send')}>
                {v.timing === 'schedule' ? '予約する' : '配信する'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 会員の画面（マイページの通知）での見え方 */}
      <dialog ref={previewDialog} className="adm-dialog" onCancel={() => previewDialog.current?.close()}>
        <div className="adm-dialog__body">
          <p className="adm-dialog__title">プレビュー（会員のマイページの通知）</p>
          <div className="adm-panel" style={{ background: '#fff' }}>
            <strong>{v.title || '（タイトル未入力）'}</strong>
            <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{v.body || '（本文未入力）'}</p>
            <p className="adm-muted" style={{ margin: '8px 0 0' }}>
              配信手段：{channelsLabel(v) || '未選択'}
            </p>
          </div>
        </div>
        <div className="adm-dialog__actions">
          <button type="button" className="adm-btn" onClick={() => previewDialog.current?.close()}>
            閉じる
          </button>
        </div>
      </dialog>
    </form>
  );
}
