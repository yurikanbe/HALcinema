import Link from 'next/link';
import type { ReactNode } from 'react';
import { adminRoutes } from '@/lib/admin/routes';

/** パンくず・画面タイトル・右側のボタン。全画面でこれを使う */
export default function PageHeader({
  title,
  crumbs = [],
  actions,
}: {
  title: string;
  /** ホームの後に続くパンくず。最後の要素は href なし */
  crumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
}) {
  return (
    <>
      <nav className="adm-crumbs" aria-label="パンくず">
        <Link href={adminRoutes.dashboard()}>ホーム</Link>
        {crumbs.map((c) => (
          <span key={c.label} style={{ display: 'contents' }}>
            <span aria-hidden="true">/</span>
            {c.href ? <Link href={c.href}>{c.label}</Link> : <span>{c.label}</span>}
          </span>
        ))}
      </nav>
      <div className="adm-title-row">
        <h1 className="adm-title">{title}</h1>
        {actions && <div className="adm-actions">{actions}</div>}
      </div>
    </>
  );
}
