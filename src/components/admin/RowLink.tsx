'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 行全体がクリックできる表の行。行の中のリンク・ボタンは、押してもこの行の移動は起きない。
 * 映画一覧・映画詳細・人物一覧などで使う。keepScroll を付けると、移動してもスクロール位置を保つ（予約一覧の詳細パネル）。
 */
export default function RowLink({
  href,
  children,
  keepScroll = false,
  focusable = false,
}: {
  href: string;
  children: ReactNode;
  keepScroll?: boolean;
  /** Tab で行に移動し、Enter で開けるようにする（ダッシュボードの本日の上映） */
  focusable?: boolean;
}) {
  const router = useRouter();
  /** 行のリンク先へ移動する */
  const go = () => router.push(href, keepScroll ? { scroll: false } : undefined);
  return (
    <tr
      className="is-link"
      tabIndex={focusable ? 0 : undefined}
      onKeyDown={focusable ? (e) => e.key === 'Enter' && e.target === e.currentTarget && go() : undefined}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        go();
      }}
    >
      {children}
    </tr>
  );
}
