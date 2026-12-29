import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { THEATER_TYPES, ageRatingLabel, genreLabel } from '@/lib/admin/constants';
import { formatDate, formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { can } from '@/lib/admin/permissions';
import { DetailMenu, PublicToggle } from '../../MovieDetailControls';
import styles from '../../movies.module.css';
import { getMovie } from '../../queries';
import RowLink from '@/components/admin/RowLink';

export const metadata: Metadata = { title: '映画詳細' };

/** 07 映画詳細 */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdminPage({ permission: 'movies.view' });
  const canEdit = can(user, 'movies.edit');
  const canSchedule = can(user, 'schedules.edit');
  const { id } = await params;
  const movie = await getMovie(id);
  if (!movie) notFound();

  // 今後の上映予定（日時の昇順）。予約済み座席数 = 有効な予約の座席数
  const upcoming = await prisma.screening.findMany({
    where: { movieId: movie.id, startTime: { gte: new Date() }, status: { not: 'CANCELLED' } },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      startTime: true,
      screen: { select: { conceptName: true } },
      _count: { select: { bookingSeats: { where: { booking: { status: 'CONFIRMED' } } } } },
    },
  });
  const hasBookedScreenings = upcoming.some((s) => s._count.bookingSeats > 0);

  return (
    <>
      <PageHeader
        title="映画詳細"
        crumbs={[{ label: '映画管理', href: adminRoutes.movies() }, { label: movie.titleJa }]}
        actions={
          <>
            {canEdit && (
              <Link href={adminRoutes.movieEdit(id)} className="adm-btn">
                編集
              </Link>
            )}
            {canSchedule && (
              <Link href={adminRoutes.scheduleNew({ movieId: id })} className="adm-btn adm-btn--primary">
                上映を登録
              </Link>
            )}
            {canEdit && <DetailMenu movieId={id} />}
          </>
        }
      />

      <div className="adm-stack">
        <section className={`adm-panel ${styles.detail}`}>
          {movie.posterImageUrl ? <img className={styles.poster} src={movie.posterImageUrl} alt={`${movie.titleJa}のポスター`} /> : <div className={styles.poster} />}
          <dl className="adm-dl">
            <dt>作品名</dt>
            <dd>{movie.titleJa}</dd>
            <dt>公開状態</dt>
            <dd>
              {canEdit ? (
                <PublicToggle movieId={id} initialPublic={movie.isActive} hasBookedScreenings={hasBookedScreenings} />
              ) : (
                <span className={`adm-badge ${movie.isActive ? 'adm-badge--blue' : 'adm-badge--gray'}`}>{movie.isActive ? '公開' : '非公開'}</span>
              )}
            </dd>
            <dt>ジャンル</dt>
            <dd>{movie.genreList.map(genreLabel).join('、') || '—'}</dd>
            <dt>上映時間</dt>
            <dd>{movie.durationMinutes}分</dd>
            <dt>公開日</dt>
            <dd>{formatDate(movie.releaseDate)}</dd>
            <dt>上映終了日</dt>
            <dd>{movie.screeningEndDate ? formatDate(movie.screeningEndDate) : '—'}</dd>
            <dt>上映シアター</dt>
            <dd>
              {THEATER_TYPES.filter((t) => movie.theaterTypes.includes(t.value)).map((t) => t.label).join('、') ||
                '—（自動編成しない）'}
            </dd>
            <dt>年齢区分</dt>
            <dd>{ageRatingLabel(movie.ageRating)}</dd>
            <dt>監督</dt>
            <dd>{movie.directors.map((p) => p.name).join('、') || '—'}</dd>
            <dt>出演者</dt>
            <dd>{movie.cast.map((p) => p.name).join('、') || '—'}</dd>
            <dt>あらすじ</dt>
            <dd style={{ whiteSpace: 'pre-wrap' }}>{movie.description || '—'}</dd>
            <dt>予告編</dt>
            <dd>
              {movie.trailerUrl ? (
                <a className="adm-link" href={movie.trailerUrl} target="_blank" rel="noreferrer">
                  予告編を見る
                </a>
              ) : (
                '—'
              )}
            </dd>
          </dl>
        </section>

        <section>
          <h2 className="adm-section-title">今後の上映予定</h2>
          <div className="adm-table-wrap">
            {upcoming.length === 0 ? (
              <p className="adm-empty">{msg('I0009')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>日時</th>
                    <th>スクリーン</th>
                    <th className="num">予約済み座席数</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.map((s) => {
                    const cells = (
                      <>
                        <td>{formatDateTime(s.startTime)}</td>
                        <td>{s.screen.conceptName}</td>
                        <td className="num">{s._count.bookingSeats}</td>
                      </>
                    );
                    return canSchedule ? (
                      <RowLink key={s.id.toString()} href={adminRoutes.scheduleEdit(s.id)}>
                        {cells}
                      </RowLink>
                    ) : (
                      <tr key={s.id.toString()}>{cells}</tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
