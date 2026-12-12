import type { Metadata } from 'next';
import Carousel3D from '@/components/movies/Carousel3D';
import type { ScreenSchedule } from '@/types';
import { getMovies } from '@/lib/movies/catalog';
import { getPublicScheduleOrEmpty } from '@/lib/movies/publicSchedule';
import MoviesClient from '../MoviesClient';
import s from '../page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 映画一覧',
};

// 上映状態と空席が日々変わるので、5分ごとに作り直す
export const revalidate = 300;

/** 作品の空席状況（満席・残りわずか） */
function computeSeatStatus(schedules: ScreenSchedule[], movieId: string): 'sold_out' | 'few' | null {
  const shows = schedules.flatMap(sc => sc.shows.filter(sh => sh.movieId === movieId));
  if (!shows.length) return null;
  if (shows.every(sh => sh.taken)) return 'sold_out';
  if (shows.some(sh => !sh.taken && sh.seats !== undefined && sh.seats <= 15)) return 'few';
  return null;
}

/** 作品一覧ページ */
export default async function MoviesPage() {
  const movies = await getMovies();
  const nowShowing = movies.filter(m => m.status === 'now_showing');
  // 公開日が近い順
  const comingSoon = movies.filter(m => m.status === 'coming_soon').sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const theatersByMovie: Record<string, string[]> = Object.fromEntries(movies.map(m => [m.id, m.theaters]));
  // 本日の上映回から空席状況を出す
  const today = (await getPublicScheduleOrEmpty())[0]?.screens ?? [];
  const seatStatus: Record<string, 'sold_out' | 'few' | null> = Object.fromEntries(
    nowShowing.map(m => [m.id, computeSeatStatus(today, m.id)])
  );
  const carouselMovies = nowShowing.map(m => ({
    id: m.id, title: m.title, category: m.category, poster: m.poster, description: m.description,
  }));

  return (
    <>
      {/* ── Dark Cinematic Hero + 22-item Carousel ── */}
      <div className={s.moviesHero}>
        <div className={s.moviesHeroHeader}>
          <div className={s.moviesHeroEyebrow}>Movie Lineup</div>
          <h1 className={s.moviesHeroTitle}>上映ラインナップ</h1>
        </div>
        <div id="top-carousel" className={s.topCarousel}>
          <Carousel3D movies={carouselMovies} itemCount={22} hasInfoPanel={false} />
        </div>
        <p className={s.moviesHeroHint}>カードをクリックで詳細へ</p>
      </div>

      <MoviesClient
        nowShowing={nowShowing}
        comingSoon={comingSoon}
        theatersByMovie={theatersByMovie}
        seatStatus={seatStatus}
      />
    </>
  );
}
