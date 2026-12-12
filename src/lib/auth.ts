import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@/lib/prisma';
import { verifyAdminCredentials } from '@/lib/admin/authCore';
import { checkPasswordWithLock } from '@/lib/account/loginLock';
import { allowRequest, clientIp } from '@/lib/api/rateLimit';
import { passwordStamp } from '@/lib/account/passwordStamp';
import { isVerificationPending } from '@/lib/account/emailVerification';
import { isDevToolsEnabled, isSeedAccountEmail } from '@/lib/dev/tools';

/** 会員ログインの失敗理由（code は 'locked' | 'rate_limited' | 'unverified'） */
export class MemberSigninError extends CredentialsSignin {
  /** 失敗理由のコードを持たせる */
  constructor(code: 'locked' | 'rate_limited' | 'unverified') {
    super();
    this.code = code;
  }
}

/** 管理画面ログインの失敗理由（code は 'invalid' | 'locked' | 'rate_limited'） */
export class AdminSigninError extends CredentialsSignin {
  /** 失敗理由のコードを持たせる */
  constructor(code: 'invalid' | 'locked' | 'rate_limited') {
    super();
    this.code = code;
  }
}

// ログイン中のアカウントの状態を確かめ直す間隔（ミリ秒）
const STATUS_CHECK_MS = 60 * 1000;

/** 利用停止・削除されていないかを確かめ、最新の権限とパスワードの指紋を返す（確認できないときは undefined） */
async function loadSessionState(userId: string): Promise<{ role: string; stamp: string } | null | undefined> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, role: true, passwordHash: true },
    });
    return user && user.status === 'ACTIVE' ? { role: user.role, stamp: passwordStamp(user.passwordHash) } : null;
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
      authorize: async (credentials, request) => {
        const email = typeof credentials?.email === 'string' ? credentials.email.trim() : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        if (!email || !password) return null;
        // 公開しているパスワードのデモアカウントは、開発環境のときだけ使える
        if (isSeedAccountEmail(email) && !isDevToolsEnabled()) return null;
        // 同じ接続元からの総当たりを防ぐ（10分に20回まで）
        if (!(await allowRequest(`login:${await clientIp(request.headers)}`, 20, 10 * 60 * 1000))) {
          throw new MemberSigninError('rate_limited');
        }

        const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        // 管理画面で利用停止にした会員はログインできない
        if (!user || !user.passwordHash || user.status === 'SUSPENDED') return null;

        // 5回続けて間違えたら15分ロック。最終ログイン日時もここで記録する
        const check = await checkPasswordWithLock(user, password);
        if (check === 'locked') throw new MemberSigninError('locked');
        if (check !== 'ok') return null;
        // メールアドレスの確認が済むまではログインさせない（パスワードが正しいときだけ伝える）
        if (await isVerificationPending(user.email)) throw new MemberSigninError('unverified');

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          pwStamp: passwordStamp(user.passwordHash),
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
      authorize: async (credentials, request) => {
        const email = typeof credentials?.email === 'string' ? credentials.email : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        // 同じ接続元からの総当たりを防ぐ（10分に20回まで）
        if (!(await allowRequest(`admin-login:${await clientIp(request.headers)}`, 20, 10 * 60 * 1000))) {
          throw new AdminSigninError('rate_limited');
        }
        const result = await verifyAdminCredentials(email, password);
        if (!result.ok) throw new AdminSigninError(result.code);
        return result.user;
      },
    }),
  ],
  callbacks: {
    /** ログイン時と一定間隔ごとに、トークンへ権限とパスワードの指紋を入れ直す */
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role: string }).role;
        token.pwStamp = (user as { pwStamp?: string }).pwStamp;
        token.checkedAt = Date.now();
        return token;
      }
      // 利用停止・削除されたアカウントや、パスワードが変わったあとの古いログインは無効にする
      if (typeof token.id === 'string' && Date.now() - Number(token.checkedAt ?? 0) > STATUS_CHECK_MS) {
        const state = await loadSessionState(token.id);
        if (state === null) return null;
        if (state !== undefined) {
          if (token.pwStamp && token.pwStamp !== state.stamp) return null;
          token.role = state.role;
          token.pwStamp = state.stamp;
          token.checkedAt = Date.now();
        }
      }
      return token;
    },
    /** トークンの ID と権限をセッションに写す */
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
});
