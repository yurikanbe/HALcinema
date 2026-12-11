import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { loadAfterMovieContext } from '@/lib/api/afterMovieContext';
import { userWatchedFirstMovieToday } from '@/lib/api/secondMovieService';
import { ensureAfterMovieNotifications } from '@/lib/api/afterMovieNotify';
import { afterMovieHref } from '@/lib/afterMovieFlow';
import AfterFlowHeader from '@/components/after-movie/AfterFlowHeader';
import shared from '@/styles/shared.module.css';
import s from '@/components/after-movie/AfterFlow.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 鑑賞後のご案内',
};

/** 鑑賞後のハブ（もう1本・フード・帰る を選ぶ） */
export default async function AfterMoviePage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>;
  searchParams: Promise<{ simulateEnd?: string }>;
}) {
  const { bookingId } = await params;
  const { simulateEnd } = await searchParams;
  const ctx = await loadAfterMovieContext(bookingId, simulateEnd);

  const now = new Date();
  // デモでは上映終了の通知もここで送る
  if (ctx.demo) {
    await ensureAfterMovieNotifications({ userId: ctx.userId, now, simulateBookingId: ctx.bookingId });
  }
  const [eligibility, orderCount] = await Promise.all([
    userWatchedFirstMovieToday({ userId: ctx.userId, bookingId: ctx.bookingId, now, simulateEnd: ctx.demo }),
    prisma.concessionOrder.count({ where: { bookingId: ctx.bookingId, userId: ctx.userId, status: { not: 'CANCELLED' } } }),
  ]);

  const secondHref = ctx.surveyCompleted
    ? afterMovieHref(bookingId, 'second', ctx.demo)
    : afterMovieHref(bookingId, 'survey', ctx.demo);

  return (
    <section className={s.page}>
      <AfterFlowHeader
        backHref={`/mypage/history/${bookingId}/ticket`}
        backLabel="電子チケット"
        movieTitle={ctx.movie.title}
        movieMeta={`${ctx.movie.screen}・${ctx.movie.timeLabel}`}
        demo={ctx.demo}
      />

      <div className={s.intro}>
        <div className={shared.sectionHint}>After the Show</div>
        <h1 className={s.title}>おつかれさまでした</h1>
        <p className={s.lead}>このあとの過ごし方をお選びください。</p>
      </div>

      <div className={s.choices}>
        {eligibility.ok ? (
          <Link href={secondHref} className={`${s.choice} ${s.choicePrimary}`}>
            <span className={s.choiceTag}>{ctx.surveyCompleted ? '割引適用中' : '2本目割引'}</span>
            <span className={s.choiceTitle}>もう1本観る</span>
            <span className={s.choiceText}>
              {ctx.surveyCompleted
                ? '移動時間に間に合う、別スクリーンの上映をご案内します。'
                : '3つの質問に答えると、別スクリーンの上映が2本目限定価格になります。'}
            </span>
            <span className={s.choiceCta}>
              {ctx.surveyCompleted ? '上映中の作品を見る' : 'アンケートに答える（約30秒）'}
              <span aria-hidden="true">→</span>
            </span>
          </Link>
        ) : (
          <div className={`${s.choice} ${s.choiceMuted}`}>
            <span className={s.choiceTitle}>もう1本観る</span>
            <span className={s.choiceText}>{eligibility.reason}</span>
          </div>
        )}

        <Link href={afterMovieHref(bookingId, 'food', ctx.demo)} className={s.choice}>
          <span className={s.choiceTag}>受取カウンター</span>
          <span className={s.choiceTitle}>館内フードを注文する</span>
          <span className={s.choiceText}>
            ロビーに並ばず、スクリーン入り口前のカウンターで受け取れます。
            {orderCount > 0 && <>（この予約で{orderCount}件注文済み）</>}
          </span>
          <span className={s.choiceCta}>
            メニューを見る<span aria-hidden="true">→</span>
          </span>
        </Link>
      </div>

      <div className={s.footerLinks}>
        <Link href="/mypage" className={s.subtleLink}>
          今日はここまで（マイページへ）
        </Link>
      </div>
    </section>
  );
}
