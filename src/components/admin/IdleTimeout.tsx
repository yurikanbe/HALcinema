'use client';

import { useEffect } from 'react';
import { signOut } from 'next-auth/react';
import { IDLE_TIMEOUT_MS } from '@/lib/admin/constants';
import { adminRoutes } from '@/lib/admin/routes';

/** 最終操作から30分たったらログアウトし、管理者ログインで W0008 を表示する */
export default function IdleTimeout() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    /** 操作がないときのログアウトまでの時間を測り直す */
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void signOut({ callbackUrl: `${adminRoutes.login()}?msg=W0008` });
      }, IDLE_TIMEOUT_MS);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, []);
  return null;
}
