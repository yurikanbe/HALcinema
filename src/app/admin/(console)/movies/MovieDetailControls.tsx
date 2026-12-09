'use client';

import { useState, useTransition } from 'react';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';
import { deleteMovie, setMoviePublic } from './actions';
import styles from './movies.module.css';

/** 映画詳細の公開状態トグル（予約済みの上映があれば W0023 で確認） */
export function PublicToggle({ movieId, initialPublic, hasBookedScreenings }: { movieId: string; initialPublic: boolean; hasBookedScreenings: boolean }) {
  const confirm = useConfirm();
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [notice, setNotice] = useState<'I0001' | 'E0006' | null>(null);
  const [pending, startTransition] = useTransition();

  /** 公開状態を切り替える */
  const onChange = async (next: boolean) => {
    if (!next && hasBookedScreenings && !(await confirm(msg('W0023')))) return;
    // 押した結果をすぐ見せ、保存に失敗したら元に戻す
    setIsPublic(next);
    startTransition(async () => {
      const { ok } = await setMoviePublic(movieId, next).catch(() => ({ ok: false }));
      if (!ok) setIsPublic(!next);
      setNotice(ok ? 'I0001' : 'E0006');
    });
  };

  return (
    <div>
      <label className="adm-choice">
        <input type="checkbox" checked={isPublic} disabled={pending} onChange={(e) => onChange(e.target.checked)} />
        {isPublic ? '公開中' : '非公開'}
      </label>
      {notice && <Message id={notice} onClose={() => setNotice(null)} />}
    </div>
  );
}

/** 右上の「…」メニュー。中に削除がある */
export function DetailMenu({ movieId }: { movieId: string }) {
  const confirm = useConfirm();
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  /** 確認のうえ映画を削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', '映画'), { danger: true, okLabel: '削除' }))) return;
    startTransition(async () => {
      // 成功すると映画一覧へ移動する。戻ってくるのは E0022 などのとき
      const result = await deleteMovie(movieId);
      setError(Object.values(result.errors)[0] ?? '');
    });
  };

  return (
    <div className={styles.menu}>
      <details>
        <summary aria-label="その他の操作">…</summary>
        <div className={styles.menuList}>
          <button type="button" className="adm-link--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        </div>
      </details>
      {error && (
        <div className={styles.menuError}>
          <Message kind="error" text={error} onClose={() => setError('')} />
        </div>
      )}
    </div>
  );
}
