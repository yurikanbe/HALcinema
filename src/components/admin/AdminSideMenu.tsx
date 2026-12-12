'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { ADMIN_MENU, type MenuItem } from '@/lib/admin/routes';
import { useLeaveConfirm } from './UnsavedGuard';

/** 表示中の画面のメニュー項目か */
function isActive(item: MenuItem, pathname: string) {
  if (item.match.length === 0) return pathname === item.href;
  return item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

/** サイドメニュー。権限のない項目は表示しない。現在の機能を強調する。 */
export default function AdminSideMenu({ role }: { role: 'ADMIN' | 'STAFF' }) {
  const pathname = usePathname() ?? '';
  const items = ADMIN_MENU.filter((item) => !item.adminOnly || role === 'ADMIN');
  const router = useRouter();
  const confirmLeave = useLeaveConfirm();

  // 入力途中なら W0007 で確認してから移動する
  const guard = (href: string) => async (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (await confirmLeave()) router.push(href);
  };

  return (
    <nav className="adm-side" aria-label="メニュー">
      <div className="adm-side__label">メニュー</div>
      {items.map((item) => {
        const active = isActive(item, pathname);
        return (
          <div key={item.href}>
            <Link
              href={item.href}
              className={`adm-side__link${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={guard(item.href)}
            >
              {item.label}
            </Link>
            {active &&
              item.children?.map((child) => (
                <Link
                  key={child.href}
                  href={child.href}
                  className={`adm-side__sub${isActive(child, pathname) ? ' is-active' : ''}`}
                  onClick={guard(child.href)}
                >
                  {child.label}
                </Link>
              ))}
          </div>
        );
      })}
    </nav>
  );
}
