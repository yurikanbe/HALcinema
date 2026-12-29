import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { toDateInputValue } from '@/lib/admin/dates';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import MovieForm from '../../MovieForm';
import { getMovie } from '../../queries';

export const metadata: Metadata = { title: '映画編集' };

/** 06 映画編集 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'movies.edit' });
  const { id } = await params;
  const movie = await getMovie(id);
  if (!movie) notFound();

  return (
    <>
      <PageHeader
        title="映画編集"
        crumbs={[
          { label: '映画管理', href: adminRoutes.movies() },
          { label: movie.titleJa, href: adminRoutes.movieDetail(id) },
          { label: '映画編集' },
        ]}
      />
      <MovieForm
        mode="edit"
        movieId={id}
        initial={{
          title: movie.titleJa,
          genres: movie.genreList,
          runtime: String(movie.durationMinutes),
          releaseDate: toDateInputValue(movie.releaseDate),
          ageRating: movie.ageRating,
          directors: movie.directors,
          cast: movie.cast,
          synopsis: movie.description ?? '',
          trailerUrl: movie.trailerUrl ?? '',
          isPublic: movie.isActive,
          theaterTypes: movie.theaterTypes,
          screeningEndDate: movie.screeningEndDate ? toDateInputValue(movie.screeningEndDate) : '',
          posterUrl: movie.posterImageUrl,
        }}
      />
    </>
  );
}
