'use client';

import { SessionProvider } from 'next-auth/react';

/** ログイン状態をクライアントに配る */
export default function SessionProviderWrapper({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
