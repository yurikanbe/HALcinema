import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { ageRatingLabel } from '@/lib/admin/constants';
import { formatJstIsoDate } from '@/lib/jstDate';
import { FORMAT_LABEL } from '@/lib/booking/screeningService';
import type { Movie } from '@/types';
import { movieColors, movieStatus } from './movieView';

// 作品データのキャッシュの目印（管理画面で作品を変えたら捨てる）
export const MOVIES_CACHE_TAG = 'public-movies';

type MovieRecord = Omit<Movie, 'status' | 'colors'> & { endDate: string | null };

/** 公開中の作品を DB から読む（5分間か、作品が変わるまでキャッシュ） */
const loadMovieRecords = unstable_cache(
  async (): Promise<MovieRecord[]> => {
    const [movies, formats] = await Promise.all([
      prisma.movie.findMany({
        where: { isActive: true, releaseDate: { not: null } },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          slug: true,
          titleJa: true,
          genre: true,
          posterImageUrl: true,
          description: true,
          durationMinutes: true,
          releaseDate: true,
          screeningEndDate: true,
          ageRating: true,
          theaterTypes: true,
          creators: { orderBy: { creatorId: 'asc' }, select: { role: true, creator: { select: { name: true } } } },
        },
      }),
      // 字幕・吹替は、これからの上映回から出す
      prisma.screening.groupBy({
        by: ['movieId', 'format'],
        where: { status: 'SCHEDULED', startTime: { gt: new Date() }, format: { in: ['SUBTITLED', 'DUBBED'] } },
      }),
    ]);

    return movies.map((m) => {
      const releaseDate = formatJstIsoDate(m.releaseDate!);
      const labels = formats
        .filter((f) => f.movieId === m.id)
        .map((f) => FORMAT_LABEL[f.format])
        .sort((a, b) => (a === '字幕' ? -1 : b === '字幕' ? 1 : 0));
      return {
        id: m.slug,
        title: m.titleJa,
        category: m.genre ?? '',
        poster: m.posterImageUrl ?? '',
        description: m.description ?? '',
        duration: m.durationMinutes,
        year: Number(releaseDate.slice(0, 4)),
        releaseDate,
        endDate: m.screeningEndDate ? formatJstIsoDate(m.screeningEndDate) : null,
        rating: ageRatingLabel(m.ageRating),
        formats: labels,
        cast: m.creators.filter((c) => c.role === 'ACTOR').map((c) => c.creator.name),
        director: m.creators.filter((c) => c.role === 'DIRECTOR').map((c) => c.creator.name),
        theaters: m.theaterTypes,
      };
    });
  },
  ['public-movies'],
  { tags: [MOVIES_CACHE_TAG], revalidate: 300 },
);

/** 公開中の作品（上映終了日を過ぎたものを除き、上映状態つき。今日は日本時間） */
export const getMovies = cache(async (): Promise<Movie[]> => {
  const today = formatJstIsoDate(new Date());
  const records = await loadMovieRecords();
  return records
    .filter((m) => !m.endDate || m.endDate >= today)
    .map(({ endDate, ...m }) => {
      void endDate;
      return { ...m, status: movieStatus(m.releaseDate, today), colors: movieColors(m.id) };
    });
});
