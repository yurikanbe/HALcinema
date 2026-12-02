'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';
import { resumeMember, suspendMember } from './actions';

const REASON_MAX = 200;

/**
 * 会員詳細の右上のボタン。
 *  - 利用を停止する：停止理由（必須・200字）を入力するダイアログ → 入力チェック（E0001・E0002）→ W0073 で確認
 *  - 停止を解除：W0074 で確認
 */
export default function MemberActions({ memberId, memberName, status }: { memberId: string; memberName: string; status: 'ACTIVE' | 'SUSPENDED' }) {
  const router = useRouter();
  const confirm = useConfirm();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<'I0001' | null>(null);

  const closeDialog = () => {
    dialog.current?.close();
    setReason('');
    setError('');
  };

  const onSuspend = async () => {
    const text = reason.trim();
    if (!text) return setError(msg('E0001', '停止理由'));
    if (text.length > REASON_MAX) return setError(msg('E0002', '停止理由', REASON_MAX));
    setError('');
    if (!(await confirm(msg('W0073', memberName), { danger: true, okLabel: '停止する' }))) return;
    startTransition(async () => {
      const result = await suspendMember(memberId, text).catch(() => ({ ok: false as const, error: msg('E0006') }));
      if (!result.ok) return setError(result.error);
      closeDialog();
      setNotice('I0001');
      router.refresh();
    });
  };

  const onResume = async () => {
    if (!(await confirm(msg('W0074', memberName)))) return;
    startTransition(async () => {
      const result = await resumeMember(memberId).catch(() => ({ ok: false as const, error: msg('E0006') }));
      if (!result.ok) return setError(result.error);
      setError('');
      setNotice('I0001');
      router.refresh();
    });
  };

  return (
    <>
      {status === 'ACTIVE' ? (
        <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={() => dialog.current?.showModal()}>
          利用を停止する
        </button>
      ) : (
        <button type="button" className="adm-btn" disabled={pending} onClick={onResume}>
          停止を解除
        </button>
      )}

      {notice && (
        <div style={{ flexBasis: '100%' }}>
          <Message id={notice} onClose={() => setNotice(null)} />
        </div>
      )}
      {status === 'SUSPENDED' && error && (
        <div style={{ flexBasis: '100%' }}>
          <Message kind="error" text={error} onClose={() => setError('')} />
        </div>
      )}

      <dialog
        ref={dialog}
        className="adm-dialog"
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
      >
        <div className="adm-dialog__body">
          <p className="adm-dialog__title">{memberName} の利用を停止します</p>
          <label className="adm-label" htmlFor="suspend-reason">
            停止理由<span className="adm-req">必須</span>
          </label>
          <textarea
            id="suspend-reason"
            className="adm-textarea"
            rows={4}
            value={reason}
            aria-invalid={!!error}
            onChange={(e) => setReason(e.target.value)}
          />
          <span className="adm-hint">残り{REASON_MAX - reason.length}文字（停止理由は運営だけが見られます）</span>
          {error && <span className="adm-field-error" style={{ display: 'block' }}>{error}</span>}
        </div>
        <div className="adm-dialog__actions">
          <button type="button" className="adm-btn" onClick={closeDialog}>
            キャンセル
          </button>
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onSuspend}>
            停止する
          </button>
        </div>
      </dialog>
    </>
  );
}
