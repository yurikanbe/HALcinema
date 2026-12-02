'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 行全体がクリックできる表の行。行の中のリンク・ボタンは、押してもこの行の移動は起きない。
 * 映画一覧・映画詳細・人物一覧で使う。
 */
export default function RowLink({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <tr
      className="is-link"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
