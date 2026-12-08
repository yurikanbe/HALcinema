import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { readFlash } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { getAdminUser } from '@/lib/admin/session';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: '管理者ログイン' };

/** 01 管理者ログイン */
export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  // ログイン済みで開いた場合はダッシュボードへ
  if (await getAdminUser()) redirect(adminRoutes.dashboard());
  const { msg } = await searchParams;

  return (
    <main className="adm-auth">
      <div className="adm-auth__card">
        <p className="adm-auth__brand">HAL CINEMA 管理</p>
        <h1 className="adm-auth__title">管理者ログイン</h1>
        <LoginForm flash={readFlash(msg)} />
      </div>
    </main>
  );
}
