import { getMovies } from '@/lib/movies/catalog';
import { getPublicNews } from '@/lib/site/news';
import { jsonOk } from '@/lib/api/response';

// 作品とお知らせが変わるので、5分ごとに作り直す
export const revalidate = 300;

/** サイト内検索に使う作品とお知らせの一覧（検索に要る項目だけ） */
export async function GET() {
  const [movies, news] = await Promise.all([getMovies(), getPublicNews()]);
  return jsonOk({
    movies: movies.map((m) => ({
      id: m.id,
      title: m.title,
      category: m.category,
      poster: m.poster,
      description: m.description,
      cast: m.cast,
      director: m.director,
      status: m.status,
    })),
    news,
  });
}
