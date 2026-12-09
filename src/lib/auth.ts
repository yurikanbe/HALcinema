import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { verifyAdminCredentials } from '@/lib/admin/authCore';

/** 管理画面ログインの失敗理由（code は 'invalid' | 'locked'） */
export class AdminSigninError extends CredentialsSignin {
  constructor(code: 'invalid' | 'locked') {
    super();
    this.code = code;
  }
}

// ログイン中のアカウントの状態を確かめ直す間隔（ミリ秒）
const STATUS_CHECK_MS = 60 * 1000;

/** 利用停止・削除されていないかを確かめ、最新の権限を返す（確認できないときは undefined） */
async function loadActiveRole(userId: string): Promise<string | null | undefined> {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true, role: true } });
    return user && user.status === 'ACTIVE' ? user.role : null;
  } catch {
    // DB に一時的につながらないときは、ログイン状態を保ったまま次の機会に確かめる
    return undefined;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // localhost / LAN IP のどちらから開いてもセッションを発行できるようにする
  trustHost: true,
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: async (credentials) => {
        const email = typeof credentials?.email === 'string' ? credentials.email.trim() : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        if (!email || !password) return null;

        const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        if (!user || !user.passwordHash) return null;

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) return null;
        // 管理画面で利用停止にした会員はログインできない
        if (user.status === 'SUSPENDED') return null;
        // 会員詳細の「最終ログイン日時」に使う
        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
    // 映画情報管理システム（/admin）用：運営管理者・運営スタッフのみ。ロック制御あり
    Credentials({
      id: 'admin-credentials',
      name: 'admin',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: async (credentials) => {
        const email = typeof credentials?.email === 'string' ? credentials.email : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        const result = await verifyAdminCredentials(email, password);
        if (!result.ok) throw new AdminSigninError(result.code);
        return result.user;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: string }).role;
        token.checkedAt = Date.now();
        return token;
      }
      // 利用停止・削除されたアカウントは、ログイン中でもセッションを無効にする
      if (typeof token.id === 'string' && Date.now() - Number(token.checkedAt ?? 0) > STATUS_CHECK_MS) {
        const role = await loadActiveRole(token.id);
        if (role === null) return null;
        if (role !== undefined) {
          token.role = role;
          token.checkedAt = Date.now();
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
});
