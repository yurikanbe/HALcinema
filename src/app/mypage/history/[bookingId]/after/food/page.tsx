import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loadAfterMovieContext } from '@/lib/api/afterMovieContext';
import { foodOrderPhase } from '@/lib/concessionWindow';
import { afterMovieHref } from '@/lib/afterMovieFlow';
import AfterFlowHeader from '@/components/after-movie/AfterFlowHeader';
import ConcessionOrderPanel from '@/components/after-movie/ConcessionOrderPanel';
import ConcessionOrderList from '@/components/after-movie/ConcessionOrderList';
import s from '@/components/after-movie/AfterFlow.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 鑑賞後のフード注文',
};

/** 鑑賞後の館内フード注文 */
export default async function AfterFoodPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ simulateEnd?: string }>;
}) {
  const { bookingId } = await params;
  const { simulateEnd } = await searchParams;
  const ctx = await loadAfterMovieContext(bookingId, simulateEnd);

  // 上映が終わる前は、上映前・上映中の注文ページで扱う
  if (!ctx.demo && foodOrderPhase(ctx.startTime, ctx.endTime) !== 'after') {
    redirect(`/mypage/history/${bookingId}/food`);
  }

  const hubHref = afterMovieHref(bookingId, '', ctx.demo);

  return (
    <section className={s.page}>
      <AfterFlowHeader
        backHref={hubHref}
        backLabel="鑑賞後のご案内"
        movieTitle={ctx.movie.title}
        movieMeta={`${ctx.movie.screen}・${ctx.movie.timeLabel}`}
        demo={ctx.demo}
      />
      <ConcessionOrderPanel bookingId={bookingId} fromScreenId={ctx.movie.screenId} simulateEnd={ctx.demo} />
      <ConcessionOrderList bookingId={ctx.bookingId} userId={ctx.userId} />
      <div className={s.footerLinks}>
        <Link href={hubHref} className={s.subtleLink}>
          鑑賞後のご案内に戻る
        </Link>
      </div>
    </section>
  );
}
