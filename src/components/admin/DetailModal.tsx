'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

/** URL（?param=）で開く詳細のモーダル。閉じると closeHref に戻す（Esc・背景クリック・閉じるボタン） */
export default function DetailModal({
  title,
  closeHref,
  param = 'detail',
  children,
}: {
  title: string;
  closeHref: string;
  param?: string;
  children: ReactNode;
}) {
  const params = useSearchParams();
  const active = params.has(param);
  const ref = useRef<HTMLDialogElement>(null);

  // URL に合わせて開け閉めする
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (active && !dialog.open) dialog.showModal();
    if (!active && dialog.open) dialog.close();
  }, [active]);

  /** URL を一覧に戻して閉じる（サーバーへの読み直しはしない） */
  const close = () => {
    ref.current?.close();
    window.history.pushState(null, '', closeHref);
  };

  return (
    <dialog
      ref={ref}
      className="adm-dialog adm-modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        // 枠の外（背景）を押したら閉じる
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="adm-modal__head">
        <h2 className="adm-section-title" style={{ margin: 0 }}>
          {title}
        </h2>
        <button type="button" className="adm-btn adm-btn--small" onClick={close}>
          閉じる
        </button>
      </div>
      <div className="adm-modal__body">{children}</div>
    </dialog>
  );
}
