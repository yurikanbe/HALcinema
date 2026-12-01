'use client';

import { signOut } from 'next-auth/react';
import { adminRoutes } from '@/lib/admin/routes';

export default function LogoutButton() {
  return (
    <button type="button" className="adm-btn adm-btn--small" onClick={() => signOut({ callbackUrl: adminRoutes.login() })}>
      ログアウト
    </button>
  );
}
