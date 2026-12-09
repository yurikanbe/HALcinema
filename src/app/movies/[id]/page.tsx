import type { Metadata } from 'next';
import Link from 'next/link';
import type { ScreenSchedule } from '@/types';
import { getMovies } from '@/lib/movies';
import { getPublicScheduleOrEmpty } from '@/lib/api/publicSchedule';
import { notFound } from 'next/navigation';
import PosterLightbox from '@/components/ui/PosterLightbox';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';
import { buildReserveUrl } from '@/lib/reserveData';

// 上映状態と上映回が日々変わるので、5分ごとに作り直す
export const revalidate = 300;

/** 事前には作らず、初めて開かれたときに作ってキャッシュする */
export async function generateStaticParams() {
  return [];
}

const THEATER_NAME: Record<string,string> = { starry: 'Starry Theater', abyss: 'Abyss Theater', cyber: 'Cyber Theater' };

/** 作品詳細ページのタイトルと説明 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const movie = getMovies().find(m => m.id === id);
  return { title: movie ? `HAL CINEMA | ${movie.title}` : 'HAL CINEMA' };
}

/** 上映時間を「X時間Y分」にする */
function formatDuration(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** 作品詳細ページ */
export default async function MovieDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const movies = getMovies();
  const movie = movies.find(m => m.id === id);
  if (!movie) notFound();

  // 上映がある最初の日のスケジュールを出す
  const days = movie.status === 'now_showing' ? await getPublicScheduleOrEmpty() : [];
  const showDay = days.find(d => d.screens.some(sc => sc.shows.some(sh => sh.movieId === id)));
  const byTheater = new Map<string, { screen: string; shows: ScreenSchedule['shows'] }[]>();
  for (const s of showDay?.screens ?? []) {
    const movieShows = s.shows.filter(sh => sh.movieId === id);
    if (!movieShows.length) continue;
    if (!byTheater.has(s.theaterId)) byTheater.set(s.theaterId, []);
    byTheater.get(s.theaterId)!.push({ screen: s.screen, shows: movieShows });
  }
  const showDate = showDay?.date ?? '';
  const [, showMonth, showDayNum] = showDate.split('-').map(Number);
  const scheduleTitle = showDay === days[0] ? '本日の上映スケジュール' : `${showMonth}月${showDayNum}日の上映スケジュール`;

  const posterStyle: React.CSSProperties = movie.poster
    ? { background: `url('${movie.poster}') center/cover no-repeat` }
    : { backgroundImage: `linear-gradient(160deg,#0a2060,#1a4a8a)` };

  return (
    <>
      <section className={`${shared.section} ${s.sectionTop}`}>
        <div className={s.backLink}>
          <Link href="/movies" className={`${shared.textLink} ${s.backLink}`}>← 作品一覧に戻る</Link>
        </div>

        <div className={shared.movieHeroGrid}>
          {movie.poster ? (
            <PosterLightbox
              posterUrl={movie.poster}
              title={movie.title}
              posterClassName={shared.moviePosterCard}
              style={posterStyle}
            />
          ) : (
            <div className={shared.moviePosterCard} style={posterStyle} />
          )}
          <div>
            <div className={shared.movieDetailGenre}>{movie.category}</div>
            <h1 className={shared.movieDetailTitle}>{movie.title}</h1>
            <div className={shared.movieChips}>
              <span className={shared.metaChip}>{formatDuration(movie.duration)}</span>
              <span className={shared.metaChip}>{movie.releaseDate.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日')}公開</span>
              <span className={shared.metaChip}>{movie.rating}</span>
              {movie.formats?.map(f => <span key={f} className={shared.metaChip}>{f}</span>)}
              {movie.status === 'coming_soon' && <span className={shared.metaChip}>Coming Soon</span>}
            </div>
            <p className={shared.movieDetailDesc}>{movie.description}</p>
            {movie.cast.length > 0 && (
              <div className={s.castBlock}>
                <div className={shared.subHeading}>出演</div>
                <div className={shared.castList}>
                  {movie.cast.map(c => <span key={c} className={shared.castChip}>{c}</span>)}
                </div>
              </div>
            )}
            {(() => {
              const directors = Array.isArray(movie.director)
                ? movie.director
                : movie.director
                  ? [movie.director]
                  : [];

              if (directors.length === 0) return null;

              return (
              <div className={s.directorBlock}>
                <div className={shared.subHeading}>監督</div>
                <div className={shared.castList}>
                  {directors.map(d => (
                    <span key={d} className={shared.castChip}>{d}</span>
                  ))}
                </div>
              </div>
              );
            })()}
            <Link href={`/reserve?movieId=${movie.id}`} className={`${shared.btn} ${shared.btnSolid} ${s.reserveBtn}`}>
              オンライン予約
            </Link>
          </div>
        </div>
      </section>

      {/* ── Related Movies ── */}
      {(() => {
        const related = movies
          .filter(m => m.category === movie.category && m.id !== movie.id && m.status === 'now_showing')
          .slice(0, 4);
        if (!related.length) return null;
        return (
          <section className={`${shared.section} ${s.relatedSection}`}>
            <div className={shared.sectionHead}>
              <div>
                <div className={shared.sectionHint}>Same Genre</div>
                <h2 className={shared.sectionTitle}>同ジャンルの作品</h2>
              </div>
              <Link href="/movies" className={shared.textLink}>すべて見る →</Link>
            </div>
            <div className={`${shared.filmGrid} ${shared.filmGridMovies}`}>
              {related.map(m => (
                <Link key={m.id} className={`${shared.filmCard} ${shared.filmCardPortrait}`} href={`/movies/${m.id}`}>
                  <div className={shared.filmCardPoster}>
                    <img className={shared.filmCardPosterImg} src={m.poster} alt="" loading="lazy" decoding="async" />
                    <div className={shared.filmCardPosterOverlay} />
                    <div className={shared.filmCardBadge}>{m.category}</div>
                  </div>
                  <div className={shared.filmCardBody}>
                    <div className={shared.filmCardTitle}>{m.title}</div>
                    <div className={shared.filmCardFooter}>
                      <div className={shared.filmCardMeta}>{m.formats?.join('・') ?? '—'}</div>
                      <span className={shared.filmCardCta}>詳細 →</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })()}

      {byTheater.size > 0 && (
        <section className={`${shared.section} ${s.scheduleSection}`}>
          <div className={shared.sectionHead}>
            <div>
              <div className={shared.sectionHint}>Showtime</div>
              <h2 className={shared.sectionTitle}>{scheduleTitle}</h2>
            </div>
            <Link href="/schedule" className={shared.textLink}>全日程を見る</Link>
          </div>
          <div className={shared.scheduleGrid}>
            {Array.from(byTheater.entries()).map(([theaterId, screenList]) =>
              screenList.map(({ screen, shows }) => (
                <div key={`${theaterId}-${screen}`} className={shared.scheduleTheater}>
                  <div className={shared.scheduleTheaterHeader}>
                    <span className={shared.scheduleTheaterName}>{THEATER_NAME[theaterId]}</span>
                    <span className={shared.scheduleTheaterBadge}>{screen}</span>
                  </div>
                  <div className={shared.timeSlots}>
                    {shows.map(show => (
                      show.taken ? (
                        <button key={show.start} className={`${shared.timeBtn} ${shared.timeBtnTaken}`}>
                          <span className={shared.timeBtnTime}>{show.start}</span>
                          <span className={shared.timeBtnInfo}>満席</span>
                        </button>
                      ) : (
                        <Link
                          key={show.start}
                          href={buildReserveUrl({
                            movieId: id,
                            theaterId: theaterId as 'starry' | 'abyss' | 'cyber',
                            screen,
                            time: show.start,
                            date: showDate,
                            format: show.format,
                          })}
                          className={shared.timeBtn}
                        >
                          <span className={shared.timeBtnTime}>{show.start}</span>
                          <span className={shared.timeBtnInfo}>残席 {show.seats}</span>
                        </Link>
                      )
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </>
  );
}
