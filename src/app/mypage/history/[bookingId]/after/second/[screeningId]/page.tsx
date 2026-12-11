import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadAfterMovieContext } from '@/lib/api/afterMovieContext';
import { getSecondMovieRecommendations } from '@/lib/api/secondMovieService';
import { afterMovieHref } from '@/lib/afterMovieFlow';
import AfterFlowHeader from '@/components/after-movie/AfterFlowHeader';
import SecondSeatPicker from '@/components/after-movie/SecondSeatPicker';
import s from '@/components/after-movie/AfterFlow.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 2本目の座席を選ぶ',
};

/** 2本目の座席選択と購入 */
export default async function SecondSeatPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string; screeningId: string }>;
  searchParams: Promise<{ simulateEnd?: string }>;
}) {
  const { bookingId, screeningId } = await params;
  const { simulateEnd } = await searchParams;
  const ctx = await loadAfterMovieContext(bookingId, simulateEnd);
  const listHref = afterMovieHref(bookingId, 'second', ctx.demo);

  const result = await getSecondMovieRecommendations({
    userId: ctx.userId,
    bookingId: ctx.bookingId,
    simulateEnd: ctx.demo,
  });
  if (!result.eligible) redirect(afterMovieHref(bookingId, '', ctx.demo));
  if (!result.surveyCompleted) redirect(afterMovieHref(bookingId, 'survey', ctx.demo));

  // 一覧に出ない上映（間に合わない・満席など）は選べない
  const rec = result.recommendations.find((r) => r.screeningId === screeningId);
  if (!rec) redirect(listHref);

  return (
    <section className={s.page}>
      <AfterFlowHeader
        backHref={listHref}
        backLabel="作品の一覧"
        movieTitle={ctx.movie.title}
        movieMeta={`${ctx.movie.screen}・${ctx.movie.timeLabel}`}
        demo={ctx.demo}
        step={3}
      />
      <SecondSeatPicker
        parentBookingId={bookingId}
        demo={ctx.demo}
        screening={{
          id: rec.screeningId,
          movieTitle: rec.movieTitle,
          poster: rec.poster ?? null,
          startTimeLabel: rec.startTimeLabel,
          minutesUntilStart: rec.minutesUntilStart,
          screenName: rec.conceptName,
          walkMinutes: rec.walkMinutes,
          normalPrice: rec.normalPrice,
          secondMoviePrice: rec.secondMoviePrice,
        }}
      />
    </section>
  );
}
