'use client';

import { useRouter } from 'next/navigation';
import { startTransition, useEffect } from 'react';
import { Message } from '@/components/admin/Message';

/**
 * 画面の表示に失敗したとき（データベースに一時的につながらないなど）に出す。
 * ヘッダー・サイドメニューは残したまま、E0006 と再読み込みボタンを表示する。
 */
export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    console.error('[admin] 画面の表示に失敗しました', error);
  }, [error]);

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
