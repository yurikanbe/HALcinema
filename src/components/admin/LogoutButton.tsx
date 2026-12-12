'use client';

import { signOut } from 'next-auth/react';
import { adminRoutes } from '@/lib/admin/routes';
import { useLeaveConfirm } from './UnsavedGuard';

/** 管理画面のログアウトボタン */
export default function LogoutButton() {
  const confirmLeave = useLeaveConfirm();
  return (
    <button
      type="button"
      className="adm-btn adm-btn--small"
      onClick={async () => {
        // 入力途中なら W0007。OK でログアウト
        if (await confirmLeave()) signOut({ callbackUrl: adminRoutes.login() });
      }}
    >
      ログアウト
    </button>
  );
}
