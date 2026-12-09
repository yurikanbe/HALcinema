'use client';

import { useRouter } from 'next/navigation';
import { startTransition, useEffect } from 'react';
import { Message } from '@/components/admin/Message';

/** 画面の表示に失敗したときの E0006 表示 */
export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error('[admin] 画面の表示に失敗しました', error);
  }, [error]);

  /** 画面を再取得して描画し直す */
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <div className="adm-stack">
      <Message id="E0006" />
      <div>
        <button type="button" className="adm-btn adm-btn--primary" onClick={retry}>
          再読み込み
        </button>
      </div>
    </div>
  );
}
