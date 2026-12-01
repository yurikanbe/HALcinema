'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 予約サイト共通の背景・ヘッダー・フッター。
 * /admin 配下（映画情報管理システム）では表示せず、子要素だけを描画する。
 */
export default function PublicChrome({
  nav,
  banner,
  reveal,
  footer,
  children,
}: {
  nav: ReactNode;
  banner: ReactNode;
  reveal: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (pathname === '/admin' || pathname?.startsWith('/admin/')) {
    return <>{children}</>;
  }

  return (
    <>
      <div className="bg-stack" aria-hidden="true">
        <span className="bg-layer bg-layer--1"></span>
        <span className="bg-layer bg-layer--2"></span>
        <span className="bg-layer bg-layer--3"></span>
        <span className="bg-layer bg-layer--4"></span>
      </div>
      <div className="accent-lines accent-lines--1" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--2" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--3" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-1" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-2" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-3" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-4" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-5" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-6" aria-hidden="true"></div>
      <div className="accent-lines accent-lines--short-7" aria-hidden="true"></div>
      <div className="page">
        {nav}
        {banner}
        {reveal}
        {children}
        {footer}
      </div>
    </>
  );
}
