'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Movie } from '@/types';
import FilterButtonGroup from '@/components/ui/FilterButtonGroup';
import shared from '@/styles/shared.module.css';

const THEATER_LABEL: Record<string,string> = { starry: 'Starry', abyss: 'Abyss', cyber: 'Cyber' };

/** 上映時間を「X時間Y分」にする */
function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** 公開日 YYYY-MM-DD を「M月D日」にする */
function formatRelease(date: string) {
  const [, m, d] = date.split('-').map(Number);
  return `${m}月${d}日`;
}

interface Props {
  nowShowing: Movie[];
  comingSoon: Movie[];
  theatersByMovie: Record<string, string[]>;
  seatStatus: Record<string, 'sold_out' | 'few' | null>;
}

/** 作品一覧（絞り込みつき） */
export default function MoviesClient({ nowShowing, comingSoon, theatersByMovie, seatStatus }: Props) {
  const [activeTheater, setActiveTheater] = useState('all');

  const filteredNow = nowShowing.filter(m => {
    if (activeTheater === 'all') return true;
    return (theatersByMovie[m.id] ?? []).includes(activeTheater);
  });

  return (
    <>
      {/* ── Now Showing ── */}
      <section className={shared.section}>
        <div className={shared.sectionHead}>
          <div>
            <div className={shared.sectionHint}>Now Showing</div>
            <h2 className={shared.sectionTitle}>上映中</h2>
          </div>
          <FilterButtonGroup
            options={['all', 'starry', 'abyss', 'cyber'].map(t => ({
              value: t,
              label: t === 'all' ? 'すべて' : THEATER_LABEL[t],
            }))}
            active={activeTheater}
            onChange={setActiveTheater}
            className={shared.moviesFilter}
            id="theater-filter"
          />
        </div>

        <div className={`${shared.filmGrid} ${shared.filmGridMovies}`} id="now-showing-grid">
          {filteredNow.map(m => {
            const theaters = (theatersByMovie[m.id] ?? []).map(t => THEATER_LABEL[t]).join('・');
            const status = seatStatus[m.id];
            return (
              <Link key={m.id} className={`${shared.filmCard} ${shared.filmCardPortrait}`} href={`/movies/${m.id}`}>
                <div className={shared.filmCardPoster}>
                  <img className={shared.filmCardPosterImg} src={m.poster} alt="" loading="lazy" decoding="async" />
                  <div className={shared.filmCardPosterOverlay}></div>
                  <div className={shared.filmCardBadge}>{m.category}</div>
                  {status === 'sold_out' && (
                    <div className={`${shared.filmCardSeatBadge} ${shared.filmCardSeatBadgeSoldOut}`}>満席</div>
                  )}
                  {status === 'few' && (
                    <div className={`${shared.filmCardSeatBadge} ${shared.filmCardSeatBadgeFew}`}>残席わずか</div>
                  )}
                </div>
                <div className={shared.filmCardBody}>
                  <div className={shared.filmCardTitle}>{m.title}</div>
                  <div className={shared.filmCardFooter}>
                    <div className={shared.filmCardMeta}>{formatDuration(m.duration)} · {theaters || '—'}</div>
                    <span className={shared.filmCardCta}>詳細 →</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className={shared.sectionDivider}><hr /></div>

      {/* ── Coming Soon ── */}
      <section className={shared.section}>
        <div className={shared.sectionHead}>
          <div>
            <div className={shared.sectionHint}>Coming Soon</div>
            <h2 className={shared.sectionTitle}>近日公開</h2>
          </div>
        </div>
        <div className={`${shared.filmGrid} ${shared.filmGridMovies}`}>
          {comingSoon.map(m => (
            <Link key={m.id} className={`${shared.filmCard} ${shared.filmCardPortrait}`} href={`/movies/${m.id}`}>
              <div className={shared.filmCardPoster}>
                <img className={shared.filmCardPosterImg} src={m.poster} alt="" loading="lazy" decoding="async" />
                <div className={shared.filmCardBadge}>{m.category}</div>
              </div>
              <div className={shared.filmCardBody}>
                <div className={shared.filmCardTitle}>{m.title}</div>
                <div className={shared.filmCardFooter}>
                  <div className={shared.filmCardMeta}>{formatRelease(m.releaseDate)}公開</div>
                  <span className={shared.filmCardCta}>詳細 →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
