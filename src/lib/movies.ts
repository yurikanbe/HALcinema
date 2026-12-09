import moviesData from '@/data/movies.json';
import type { Movie } from '@/types';
import { formatJstIsoDate } from '@/lib/jstDate';

type MovieRecord = Omit<Movie, 'status'>;

const records = moviesData as MovieRecord[];

/** 公開日と今日（YYYY-MM-DD）から上映状態を決める */
export function movieStatus(releaseDate: string, today: string): Movie['status'] {
  return releaseDate <= today ? 'now_showing' : 'coming_soon';
}

/** 上映状態つきの作品一覧（今日は日本時間） */
export function getMovies(today: string = formatJstIsoDate(new Date())): Movie[] {
  return records.map((m) => ({ ...m, status: movieStatus(m.releaseDate, today) }));
}
