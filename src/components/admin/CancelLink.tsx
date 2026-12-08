'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { useLeaveConfirm } from './UnsavedGuard';

/**
 * キャンセルのリンク。入力途中なら W0007 で確認してから移動する（OK で移動、キャンセルでその場に留まる）。
 * className を渡さなければ「リンク表記」、`adm-btn` を渡せばボタン表記になる。
 */
export default function CancelLink({
  href,
  children,
  className = 'adm-link',
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const confirmLeave = useLeaveConfirm();

  const onClick = async (e: MouseEvent<HTMLAnchorElement>) => {
    // 別タブで開く操作などはそのまま通す
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (await confirmLeave()) router.push(href);
  };

  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
