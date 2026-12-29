import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import MovieForm from '../MovieForm';

export const metadata: Metadata = { title: '映画登録' };

/** 05 映画登録 */
export default async function Page() {
  await requireAdminPage({ permission: 'movies.edit' });
  return (
    <>
      <PageHeader title="映画登録" crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: '映画登録' }]} />
      <MovieForm
        mode="create"
        initial={{
          title: '',
          genres: [],
          runtime: '',
          releaseDate: '',
          ageRating: '',
          directors: [],
          cast: [],
          synopsis: '',
          trailerUrl: '',
          isPublic: false, // 新規の初期値は非公開
          theaterTypes: [],
          screeningEndDate: '',
          posterUrl: null,
        }}
      />
    </>
  );
}
