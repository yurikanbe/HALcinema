import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loadAfterMovieContext } from '@/lib/api/afterMovieContext';
import { getSecondMovieRecommendations } from '@/lib/api/secondMovieService';
import { afterMovieHref, formatMinutesLeft, secondSeatHref } from '@/lib/afterMovieFlow';
import { formatYen } from '@/lib/reserveData';
import AfterFlowHeader from '@/components/after-movie/AfterFlowHeader';
import shared from '@/styles/shared.module.css';
import s from '@/components/after-movie/AfterFlow.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 2本目を選ぶ',
};

/** 2本目に観られる上映の一覧 */
export default async function SecondMoviePage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ simulateEnd?: string; unlocked?: string }>;
}) {
  const { bookingId } = await params;
  const { simulateEnd, unlocked } = await searchParams;
  const ctx = await loadAfterMovieContext(bookingId, simulateEnd);

  const result = await getSecondMovieRecommendations({
    userId: ctx.userId,
    bookingId: ctx.bookingId,
    simulateEnd: ctx.demo,
  });
  if (!result.eligible) redirect(afterMovieHref(bookingId, '', ctx.demo));
  if (!result.surveyCompleted) redirect(afterMovieHref(bookingId, 'survey', ctx.demo));

  const { recommendations } = result;

  return (
    <section className={s.page}>
      <AfterFlowHeader
        backHref={afterMovieHref(bookingId, '', ctx.demo)}
        backLabel="鑑賞後のご案内"
        movieTitle={ctx.movie.title}
        movieMeta={`${ctx.movie.screen}・${ctx.movie.timeLabel}`}
        demo={ctx.demo}
        step={2}
      />

      {unlocked === '1' && (
        <div className={s.unlocked} role="status">
          <strong>2本目限定価格が使えるようになりました。</strong>
          <span>アンケートへのご協力ありがとうございます。</span>
        </div>
      )}

      <div className={s.intro}>
        <div className={shared.sectionHint}>Watch One More</div>
        <h1 className={s.title}>2本目を選ぶ</h1>
        <p className={s.lead}>
          {ctx.movie.screen}から歩いて間に合う上映だけを、開始が近い順に並べています。
        </p>
      </div>

      {recommendations.length === 0 ? (
        <div className={s.emptyCard}>
          <p className={s.emptyTitle}>いまから間に合う上映はありません</p>
          <p className={s.emptyText}>別の日の上映は、上映スケジュールからお探しいただけます。</p>
          <div className={s.emptyActions}>
            <Link href="/schedule" className={shared.btn}>
              上映スケジュール
            </Link>
            <Link href={afterMovieHref(bookingId, 'food', ctx.demo)} className={s.subtleLink}>
              館内フードを注文する
            </Link>
          </div>
        </div>
      ) : (
        <ul className={s.recList}>
          {recommendations.map((rec, i) => (
            <li key={rec.screeningId}>
              <Link href={secondSeatHref(bookingId, rec.screeningId, ctx.demo)} className={s.rec}>
                <span
                  className={s.recPoster}
                  style={rec.poster ? { backgroundImage: `url('${rec.poster}')` } : undefined}
                  aria-hidden="true"
                />
                <span className={s.recBody}>
                  <span className={s.recTimeRow}>
                    <span className={s.recTime}>{rec.startTimeLabel}</span>
                    <span className={s.recCountdown}>{formatMinutesLeft(rec.minutesUntilStart)}</span>
                    {i === 0 && <span className={s.recBadge}>おすすめ</span>}
                  </span>
                  <span className={s.recTitle}>{rec.movieTitle}</span>
                  <span className={s.recMeta}>
                    {rec.conceptName}・徒歩約{rec.walkMinutes}分・残り{rec.availableSeats}席
                  </span>
                  <span className={s.recPrice}>
                    <span className={s.recPriceOld}>{formatYen(rec.normalPrice)}</span>
                    <span className={s.recPriceNew}>{formatYen(rec.secondMoviePrice)}</span>
                  </span>
                </span>
                <span className={s.recArrow} aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
