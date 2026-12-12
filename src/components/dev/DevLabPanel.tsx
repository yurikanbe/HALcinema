'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn, signOut, useSession } from 'next-auth/react';
import shared from '@/styles/shared.module.css';
import { DEV_DEMO_PASSWORD } from '@/lib/dev/tools';
import s from './DevLabPanel.module.css';

interface LabBooking {
  id: string;
  bookingNumber: string;
  status: string;
  movieTitle: string;
  startTime: string;
  seats: string[];
  pendingOutgoing: number;
  pendingIncoming: number;
}

interface LabUser {
  id: string;
  email: string;
  name: string;
  role: string;
  hint: string;
  bookings: LabBooking[];
}

interface LabScreening {
  id: string;
  movieTitle: string;
  time: string;
  date: string;
  format: string;
  reserveUrl: string;
}

// 上映終了デモに使える予約
interface LabAfterBooking {
  id: string;
  movieTitle: string;
  startTime: string;
  seats: string[];
}

interface LabData {
  password: string;
  currentUser: { id: string; role: string } | null;
  demoUsers: LabUser[];
  afterDemoBookings: LabAfterBooking[];
  screenings: LabScreening[];
}

/** 開発用のデモ操作パネル */
export default function DevLabPanel() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [lab, setLab] = useState<LabData | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** 開発ラボの表示内容を読み込む */
  const loadLab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dev/lab', { cache: 'no-store' });
      const data = (await res.json()) as LabData & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to load dev lab');
      setLab(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLab();
  }, [loadLab, session?.user?.email]);

  /** デモ会員でログインする */
  const loginAs = async (email: string) => {
    setSwitchingEmail(email);
    setMessage(null);
    setError(null);
    try {
      // 先に signOut すると CSRF / cookie レースで失敗しやすいので、上書きログインする
      const result = await signIn('credentials', {
        email,
        password: DEV_DEMO_PASSWORD,
        redirect: false,
      });
      if (!result || result.error || result.ok === false) {
        throw new Error(
          `ログインに失敗しました（${result?.error ?? 'unknown'}）。` +
            ' http://localhost:3000/dev で開き直すか、下の「デモユーザーを再作成」を試してください。',
        );
      }
      setMessage(`${email} としてログインしました`);
      router.refresh();
      await loadLab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ログインに失敗しました');
    } finally {
      setSwitchingEmail(null);
    }
  };

  /** ログアウトする */
  const handleLogout = async () => {
    await signOut({ redirect: false });
    setMessage('ログアウトしました');
    router.refresh();
    await loadLab();
  };

  if (loading && !lab) {
    return <div className={s.section}>開発ラボを読み込んでいます…</div>;
  }

  if (error && !lab) {
    return <div className={`${s.message} ${s.messageError}`}>{error}</div>;
  }

  if (!lab) return null;

  const afterDemoBookings = lab.afterDemoBookings ?? [];

  return (
    <div className={s.wrap}>
      <div className={s.banner} role="note">
        <strong>開発専用ページ</strong> — 本番ビルドでは表示されません。
        共通パスワード: <code>{lab.password}</code>
      </div>

      {message && <div className={`${s.message} ${s.messageSuccess}`}>{message}</div>}
      {error && <div className={`${s.message} ${s.messageError}`}>{error}</div>}

      <section className={s.section}>
        <h2 className={s.sectionTitle}>現在のセッション</h2>
        <div className={s.currentUser}>
          <div>
            {status === 'authenticated' && session?.user ? (
              <>
                <strong>{session.user.name ?? session.user.email}</strong>
                <div className={s.accountEmail}>{session.user.email}</div>
              </>
            ) : (
              <span>未ログイン（ゲスト）</span>
            )}
          </div>
          <div className={s.actions}>
            {status === 'authenticated' && (
              <button type="button" className={shared.btn} onClick={handleLogout}>
                ログアウト
              </button>
            )}
            <button type="button" className={shared.btn} onClick={loadLab}>
              状態を更新
            </button>
          </div>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.sectionTitle}>デモアカウント切り替え</h2>
        <p className={s.sectionLead}>
          ワンクリックでログインできます。2アカウントの交換テストは A → B の順に切り替えてください。
        </p>
        <div className={s.accountGrid}>
          {lab.demoUsers.map((user) => {
            const isActive = session?.user?.email === user.email;
            return (
              <div
                key={user.id}
                className={`${s.accountCard}${isActive ? ` ${s.accountCardActive}` : ''}`}
              >
                <div className={s.accountMeta}>{user.role}</div>
                <div className={s.accountName}>{user.name}</div>
                <div className={s.accountEmail}>{user.email}</div>
                <div className={s.accountHint}>{user.hint}</div>
                {user.bookings.length > 0 && (
                  <div className={s.bookingList}>
                    {user.bookings.map((booking) => (
                      <div key={booking.id} className={s.bookingRow}>
                        {booking.bookingNumber} · {booking.movieTitle} · {booking.seats.join(', ') || '座席なし'}
                        {booking.pendingIncoming > 0 && ` · 受信 ${booking.pendingIncoming} 件`}
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  className={`${shared.btn} ${shared.btnSolid}`}
                  disabled={isActive || switchingEmail === user.email}
                  onClick={() => loginAs(user.email)}
                >
                  {switchingEmail === user.email
                    ? '切り替え中…'
                    : isActive
                      ? 'ログイン中'
                      : 'このユーザーでログイン'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.sectionTitle}>座席交換のテスト手順</h2>
        <ol className={s.steps}>
          <li>
            <strong>デモユーザーA</strong> でログイン → 下の上映回から予約 → 席を確定
          </li>
          <li>
            <strong>デモユーザーB</strong> に切り替え → 同じ上映回 → 先約席をクリック → 交換リクエスト送信
          </li>
          <li>
            再び <strong>A</strong> に切り替え →{' '}
            <Link href="/mypage/seat-move">/mypage/seat-move</Link> で承諾または拒否
          </li>
          <li>
            <strong>B</strong> に戻る → 予約フローの確認画面で承認済み席を確認 → 決済
          </li>
        </ol>
      </section>

      <section className={s.section}>
        <h2 className={s.sectionTitle}>上映終了デモ（通知＋アンケート）</h2>
        <p className={s.sectionLead}>
          ログイン中のアカウントの決済済み予約を、上映が終わったものとして鑑賞後の画面を開きます。
        </p>
        <div className={s.screeningList}>
          {afterDemoBookings.length === 0 ? (
            <div>決済済みの予約がありません。下の上映回から予約してください。</div>
          ) : (
            afterDemoBookings.map((booking) => (
              <div key={booking.id} className={s.screeningRow}>
                <span>
                  {booking.movieTitle} · {booking.startTime} · {booking.seats.join(', ')}
                </span>
                <Link href={`/mypage/history/${booking.id}/after?simulateEnd=1`} className={`${shared.btn} ${shared.btnSolid}`}>
                  上映終了として開く
                </Link>
              </div>
            ))
          )}
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.sectionTitle}>クイックリンク</h2>
        <div className={s.linkGrid}>
          <Link href="/reserve" className={s.quickLink}>
            オンライン予約
          </Link>
          <Link href="/mypage/seat-move" className={s.quickLink}>
            交換リクエスト応答
          </Link>
          <Link href="/mypage/history" className={s.quickLink}>
            予約履歴
          </Link>
          <Link href="/login" className={s.quickLink}>
            通常ログイン
          </Link>
        </div>
      </section>

      <section className={s.section}>
        <h2 className={s.sectionTitle}>直近の上映回（ワンクリック予約）</h2>
        <p className={s.sectionLead}>同じ上映回を選ぶと、交換テストがしやすくなります。</p>
        <div className={s.screeningList}>
          {lab.screenings.length === 0 ? (
            <div>予約可能な上映回がありません。`npm run db:seed` を実行してください。</div>
          ) : (
            lab.screenings.map((screening) => (
              <div key={screening.id} className={s.screeningRow}>
                <span>
                  {screening.movieTitle} · {screening.date} {screening.time} · {screening.format}
                </span>
                <Link href={screening.reserveUrl} className={`${shared.btn} ${shared.btnSolid}`}>
                  この回を予約
                </Link>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
