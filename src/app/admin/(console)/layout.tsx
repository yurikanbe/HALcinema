import type { ReactNode } from 'react';
import { Suspense } from 'react';
import AdminSideMenu from '@/components/admin/AdminSideMenu';
import LogoutButton from '@/components/admin/LogoutButton';
import IdleTimeout from '@/components/admin/IdleTimeout';
import { ConfirmProvider } from '@/components/admin/ConfirmDialog';
import { UnsavedGuardProvider } from '@/components/admin/UnsavedGuard';
import { FlashMessage } from '@/components/admin/Message';
import { ADMIN_MENU, visibleMenu } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';

/** ログイン後の画面の共通レイアウト（運営ユーザー以外はログインへ） */
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const user = await requireAdminPage();

  return (
    <ConfirmProvider>
      <UnsavedGuardProvider>
        <header className="adm-header">
          <span className="adm-header__brand">HAL CINEMA 管理</span>
          <div className="adm-header__user">
            <span className="adm-header__name">
              {user.name}（{user.roleLabel}）
            </span>
            <LogoutButton />
          </div>
        </header>
        <div className="adm-shell">
          <AdminSideMenu items={visibleMenu(ADMIN_MENU, user)} />
          <main className="adm-main">
            <Suspense>
              <FlashMessage />
            </Suspense>
            {children}
          </main>
        </div>
        <IdleTimeout />
      </UnsavedGuardProvider>
    </ConfirmProvider>
  );
}
