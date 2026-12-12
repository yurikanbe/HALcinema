import type { Metadata } from 'next';
import { preload } from 'react-dom';
import { getMovies } from '@/lib/movies/catalog';
import { getPublicScheduleOrEmpty } from '@/lib/movies/publicSchedule';
import { THEATER_IDS } from '@/lib/site/theaterConfig';
import TheatersClient, { type TheaterToday } from './TheatersClient';

export const metadata: Metadata = {
  title: 'HAL CINEMA | シアター',
};

// 上映作品と本日の上映回が変わるので、5分ごとに作り直す
export const revalidate = 300;

/** シアター紹介ページ */
export default async function TheatersPage() {
  // 最初に見える劇場の写真は CSS の背景なので、先に読み込みを始めさせる
  preload('/images/starry/starry1.webp', { as: 'image', fetchPriority: 'high' });
  const [movies, days] = await Promise.all([getMovies(), getPublicScheduleOrEmpty(1)]);
  const today = days[0];

  const moviesByTheater = Object.fromEntries(
    THEATER_IDS.map((id) => [id, movies.filter((m) => m.status === 'now_showing' && m.theaters.includes(id))]),
  );
  const todayByTheater: Record<string, TheaterToday> = Object.fromEntries(
    THEATER_IDS.map((id) => [
      id,
      { date: today?.date ?? '', screen: today?.screens.find((sc) => sc.theaterId === id && sc.shows.length > 0) ?? null },
    ]),
  );

  return <TheatersClient moviesByTheater={moviesByTheater} todayByTheater={todayByTheater} />;
}
