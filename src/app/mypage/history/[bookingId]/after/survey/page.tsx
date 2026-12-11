import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { loadAfterMovieContext } from '@/lib/api/afterMovieContext';
import { userWatchedFirstMovieToday } from '@/lib/api/secondMovieService';
import { afterMovieHref } from '@/lib/afterMovieFlow';
import AfterFlowHeader from '@/components/after-movie/AfterFlowHeader';
import SurveyStepper from '@/components/after-movie/SurveyStepper';
import s from '@/components/after-movie/AfterFlow.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 鑑賞アンケート',
};

/** 鑑賞アンケート（1問ずつ答える） */
export default async function AfterSurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ simulateEnd?: string }>;
}) {
  const { bookingId } = await params;
  const { simulateEnd } = await searchParams;
  const ctx = await loadAfterMovieContext(bookingId, simulateEnd);

  const hubHref = afterMovieHref(bookingId, '', ctx.demo);
  const secondHref = afterMovieHref(bookingId, 'second', ctx.demo);
  if (ctx.surveyCompleted) redirect(secondHref);

  const eligibility = await userWatchedFirstMovieToday({
    userId: ctx.userId,
    bookingId: ctx.bookingId,
    now: new Date(),
    simulateEnd: ctx.demo,
  });
  if (!eligibility.ok) redirect(hubHref);

  return (
    <section className={s.page}>
      <AfterFlowHeader
        backHref={hubHref}
        backLabel="鑑賞後のご案内"
        movieTitle={ctx.movie.title}
        movieMeta={`${ctx.movie.screen}・${ctx.movie.timeLabel}`}
        demo={ctx.demo}
        step={1}
      />
      <SurveyStepper bookingId={bookingId} demo={ctx.demo} nextHref={`${secondHref}${ctx.demo ? '&' : '?'}unlocked=1`} />
    </section>
  );
}
