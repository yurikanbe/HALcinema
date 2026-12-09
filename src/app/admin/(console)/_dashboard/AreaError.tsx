'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Message } from '@/components/admin/Message';

/** ダッシュボードの領域の読み込みに失敗したときの表示（E0006 と再読み込みボタン） */
export default function AreaError() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <Message id="E0006" />
      <button
        type="button"
        className="adm-btn adm-btn--small"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? '読み込み中…' : '再読み込み'}
      </button>
    </div>
  );
}
