'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { messageKind, msg, readFlash, type MessageId } from '@/lib/admin/messages';

/** 画面上部のメッセージ。text を直接渡すか、id（と args）で渡す */
export function Message({
  id,
  args = [],
  text,
  kind,
  onClose,
}: {
  id?: MessageId;
  args?: (string | number)[];
  text?: string;
  kind?: 'error' | 'info' | 'warning';
  onClose?: () => void;
}) {
  const body = text ?? (id ? msg(id, ...args) : '');
  if (!body) return null;
  const k = kind ?? (id ? messageKind(id) : 'info');
  return (
    <div className={`adm-alert adm-alert--${k}`} role={k === 'error' ? 'alert' : 'status'}>
      <span>{body}</span>
      {onClose && (
        <button type="button" className="adm-alert__close" aria-label="閉じる" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  );
}

/**
 * 画面遷移後の結果メッセージ（?msg=I0001 など）を表示し、URL からは消す。
 * 例：router.push(`${adminRoutes.movieDetail(id)}?msg=I0001`)
 */
export function FlashMessage() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [shown, setShown] = useState<MessageId | null>(null);

  useEffect(() => {
    const id = readFlash(params.get('msg'));
    if (!id) return;
    setShown(id);
    const next = new URLSearchParams(params.toString());
    next.delete('msg');
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  if (!shown) return null;
  return <Message id={shown} onClose={() => setShown(null)} />;
}
