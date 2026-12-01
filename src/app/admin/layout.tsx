import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './admin.css';

export const metadata: Metadata = {
  title: { default: 'HAL CINEMA 管理', template: '%s | HAL CINEMA 管理' },
  robots: { index: false, follow: false },
};

/** 映画情報管理システム（/admin）全体の枠。ログイン画面もここに入る */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <div className="adm-root">{children}</div>;
}
