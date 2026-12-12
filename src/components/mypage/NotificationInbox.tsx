'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import s from './NotificationInbox.module.css';
import type { NotificationView } from '@/lib/account/notifications';
import { withFrom } from '@/lib/site/backLink';

type NotificationItem = NotificationView;

interface NotificationInboxProps {
  /** サーバーで読んだ最初の一覧 */
  initial: { notifications: NotificationItem[]; unreadCount: number; now: number };
  /** デモ用: この予約を上映終了扱いで通知する */
  simulateBookingId?: string;
}

type Filter = 'all' | 'unread';

// 通知の種類の表示名
const KIND_LABEL: Record<string, string> = {
  AFTER_MOVIE: '鑑賞後のご案内',
  SECOND_MOVIE: '2本目割引',
  REMINDER: '上映前日のご案内',
  WAITLIST: '空席のお知らせ',
  GENERAL: 'お知らせ',
};

/** 通知のリンク先（マイページ内なら通知に戻れるようにする） */
function inboxLinkHref(href: string): string {
  return href.startsWith('/mypage/') && !href.includes('from=') ? withFrom(href, 'notifications') : href;
}

/** 通知の日時を「たった今」「3時間前」「12/9」のように短くする */
function formatWhen(iso: string, now: number): string {
  const diffMin = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return 'たった今';
  if (diffMin < 60) return `${diffMin}分前`;
  if (diffMin < 24 * 60) return `${Math.floor(diffMin / 60)}時間前`;
  if (diffMin < 48 * 60) return '昨日';
  return new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Tokyo' }).format(
    new Date(iso),
  );
}

/** 通知の種類のアイコン */
function KindIcon({ kind }: { kind: string }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (kind === 'AFTER_MOVIE') {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
      </svg>
    );
  }
  if (kind === 'REMINDER') {
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4M12 14v3l2 1" />
      </svg>
    );
  }
  if (kind === 'WAITLIST') {
    return (
      <svg {...common}>
        <path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" />
        <path d="M4 11h16v5H4zM6 16v3M18 16v3" />
      </svg>
    );
  }
  if (kind === 'SECOND_MOVIE') {
    return (
      <svg {...common}>
        <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z" />
        <path d="M10 9l4 6M10 15h.01M14 9h.01" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

/** 通知の受信箱 */
export default function NotificationInbox({ initial, simulateBookingId }: NotificationInboxProps) {
  const [items, setItems] = useState<NotificationItem[]>(initial.notifications);
  const [unreadCount, setUnreadCount] = useState(initial.unreadCount);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // 最初はサーバーの時刻で表示し、サーバーとブラウザで表示がずれないようにする
  const [now, setNow] = useState(initial.now);

  /** 通知の一覧を読み込む */
  const load = useCallback(async () => {
    setError(null);
    try {
      const q = new URLSearchParams();
      if (simulateBookingId) q.set('simulateBookingId', simulateBookingId);
      const res = await fetch(`/api/notifications${q.toString() ? `?${q}` : ''}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '通知の取得に失敗しました');
      setItems(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
      setNow(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : '通知の取得に失敗しました');
    }
  }, [simulateBookingId]);

  // 最初の一覧はサーバーで読んであるので、以降は20秒ごとに読み直す
  useEffect(() => {
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [load]);

  /** 通知を1件既読にする */
  const markRead = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (!target || target.readAt) return;
    fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
      keepalive: true,
    });
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, readAt: new Date().toISOString() } : item)));
    setUnreadCount((count) => Math.max(0, count - 1));
  };

  /** 通知をすべて既読にする */
  const markAllRead = async () => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAllRead: true }),
    });
    setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    setUnreadCount(0);
  };

  const visible = filter === 'unread' ? items.filter((item) => !item.readAt) : items;

  return (
    <div className={s.wrap}>
      <div className={s.toolbar}>
        <div className={s.tabs} role="tablist" aria-label="表示する通知">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`${s.tab}${filter === 'all' ? ` ${s.tabActive}` : ''}`}
            onClick={() => setFilter('all')}
          >
            すべて
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            className={`${s.tab}${filter === 'unread' ? ` ${s.tabActive}` : ''}`}
            onClick={() => setFilter('unread')}
          >
            未読{unreadCount > 0 && <span className={s.tabCount}>{unreadCount}</span>}
          </button>
        </div>
        {unreadCount > 0 && (
          <button type="button" className={s.markAll} onClick={markAllRead}>
            すべて既読にする
          </button>
        )}
      </div>

      {error && <p className={s.error}>{error}</p>}

      {visible.length === 0 ? (
        <div className={s.empty}>
          <div className={s.emptyIcon}>
            <KindIcon kind="GENERAL" />
          </div>
          <p className={s.emptyTitle}>{filter === 'unread' ? '未読の通知はありません' : '通知はまだありません'}</p>
          <p className={s.emptyText}>映画の上映が終わると、アンケートと2本目割引のご案内が届きます。</p>
        </div>
      ) : (
        <ul className={s.list}>
          {visible.map((item) => {
            const unread = !item.readAt;
            const content = (
              <>
                <span className={`${s.icon} ${s[`icon${item.kind}`] ?? ''}`}>
                  <KindIcon kind={item.kind} />
                </span>
                <span className={s.main}>
                  <span className={s.meta}>
                    <span className={s.kind}>{KIND_LABEL[item.kind] ?? 'お知らせ'}</span>
                    <time dateTime={item.createdAt} className={s.time}>
                      {formatWhen(item.createdAt, now)}
                    </time>
                  </span>
                  <span className={s.title}>{item.title}</span>
                  <span className={s.body}>{item.body}</span>
                </span>
                <span className={s.side} aria-hidden="true">
                  {unread && <span className={s.dot} />}
                  {item.href && <span className={s.chevron}>→</span>}
                </span>
              </>
            );
            const cls = `${s.item}${unread ? ` ${s.itemUnread}` : ''}`;
            return (
              <li key={item.id}>
                {item.href ? (
                  <Link href={inboxLinkHref(item.href)} className={cls} onClick={() => markRead(item.id)}>
                    {unread && <span className={s.srOnly}>未読</span>}
                    {content}
                  </Link>
                ) : (
                  <button type="button" className={cls} onClick={() => markRead(item.id)}>
                    {unread && <span className={s.srOnly}>未読</span>}
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
