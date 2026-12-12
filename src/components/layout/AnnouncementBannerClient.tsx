'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { NewsItem } from '@/types';
import { CATEGORY_LABEL } from '@/lib/site/newsCategories';
import s from './AnnouncementBanner.module.css';

const STORAGE_KEY = 'hal-banner-dismissed';

/** ページ上部のお知らせバナー（閉じたらこのタブの間は出さない） */
export default function AnnouncementBannerClient({ featured }: { featured: Pick<NewsItem, 'id' | 'title' | 'category'> }) {
  const pathname = usePathname();
  // 最初から表示しておき（あとから差し込むと本文がずれる）、閉じたことがあれば隠す
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (sessionStorage.getItem(STORAGE_KEY) === featured.id) setVisible(false);
  }, [featured.id]);

  /** バナーを閉じる */
  function dismiss() {
    sessionStorage.setItem(STORAGE_KEY, featured.id);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className={`${s.banner}${pathname === '/' ? ` ${s.overlay}` : ''}`} role="banner">
      <div className={s.inner}>
        <span className={s.badge}>{CATEGORY_LABEL[featured.category]}</span>
        <Link href={`/news/${featured.id}`} className={s.text} onClick={dismiss}>
          {featured.title}
        </Link>
        <Link href={`/news/${featured.id}`} className={s.cta} onClick={dismiss}>
          詳細 →
        </Link>
      </div>
      <button className={s.close} onClick={dismiss} aria-label="閉じる">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  );
}
