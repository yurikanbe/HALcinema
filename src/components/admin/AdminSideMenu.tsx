'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ADMIN_MENU, type MenuItem } from '@/lib/admin/routes';

function isActive(item: MenuItem, pathname: string) {
  if (item.match.length === 0) return pathname === item.href;
  return item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

/** サイドメニュー。権限のない項目は表示しない。現在の機能を強調する。 */
export default function AdminSideMenu({ role }: { role: 'ADMIN' | 'STAFF' }) {
  const pathname = usePathname() ?? '';
  const items = ADMIN_MENU.filter((item) => !item.adminOnly || role === 'ADMIN');

  return (
    <nav className="adm-side" aria-label="メニュー">
      <div className="adm-side__label">メニュー</div>
      {items.map((item) => {
        const active = isActive(item, pathname);
        return (
          <div key={item.href}>
            <Link href={item.href} className={`adm-side__link${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
              {item.label}
            </Link>
            {active &&
              item.children?.map((child) => (
                <Link key={child.href} href={child.href} className={`adm-side__sub${isActive(child, pathname) ? ' is-active' : ''}`}>
                  {child.label}
                </Link>
              ))}
          </div>
        );
      })}
    </nav>
  );
}
