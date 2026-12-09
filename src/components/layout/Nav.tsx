'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import styles from './Nav.module.css';
import shared from '@/styles/shared.module.css';
import { NAV_LINKS } from '@/lib/navLinks';
import { isDemoAccountEmail } from '@/lib/devTools';
import SearchModal from './SearchModal';

/** サイト共通のナビゲーション */
export default function Nav() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    /** Ctrl+/ で検索を開閉する */
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setSearchOpen(p => !p);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  useEffect(() => {
    // ナビが縮むと文書が短くなり位置がずれるので、縮む位置と戻る位置に差を付ける
    /** スクロールしたらナビの見た目を変える */
    const onScroll = () => setScrolled((prev) => (prev ? window.scrollY > 8 : window.scrollY > 96));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    /** 表示中のページに合わせて状態を更新する */
    const update = () =>
      document.documentElement.style.setProperty('--nav-height', el.offsetHeight + 'px');
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      <header
        ref={headerRef}
        className={`${styles.nav}${scrolled ? ' ' + styles.navScrolled : ''}`}
        data-nav
      >
        <div className={styles.navInner}>
          <Link className={styles.logo} href="/" aria-label="HAL CINEMA ホーム">
            <img className={styles.logoImage} src="/images/logo.png" alt="HAL CINEMA" />
          </Link>
          <nav className={styles.navLinks}>
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={pathname === href ? styles.navLinkActive : undefined}
              >
                {label}
              </Link>
            ))}
            {status === 'authenticated' && (
              <Link href="/mypage" className={pathname === '/mypage' ? styles.navLinkActive : undefined}>
                マイページ
              </Link>
            )}
            {process.env.NODE_ENV === 'development' && isDemoAccountEmail(session?.user?.email) && (
              <Link href="/dev" className={pathname === '/dev' ? styles.navLinkActive : undefined}>
                Dev
              </Link>
            )}
          </nav>
          <div className={styles.navCta}>
            <button
              className={styles.searchBtn}
              onClick={() => setSearchOpen(true)}
              aria-label="検索"
            >
              <div className={styles.search}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <span className={styles.searchBtnLabel}>検索</span>
              </div>
              
              <kbd className={styles.searchKbd}>Ctrl /</kbd>
            </button>
            {status === 'authenticated' && session?.user ? (
              <div className={styles.authArea}>
                <button
                  type="button"
                  className={`${styles.authBtn} ${styles.authBtnLogout}`}
                  onClick={() => signOut({ callbackUrl: '/' })}
                >
                  ログアウト
                </button>
              </div>
            ) : status === 'unauthenticated' ? (
              <Link href="/login" className={`${styles.authBtn} ${styles.authBtnLogin}`}>
                ログイン
              </Link>
            ) : null}
          </div>
        </div>
      </header>
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
