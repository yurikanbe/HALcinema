import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { isDevToolsEnabled } from '@/lib/dev/tools';
import { formatJstTime } from '@/lib/jstDate';

/** 鑑賞後の各画面で使う、本人の1本目予約とデモの有無を読む */
export async function loadAfterMovieContext(bookingIdParam: string, simulateEndParam?: string) {
  const session = await auth();
  if (!session?.user) redirect('/mypage');

  let bookingId: bigint;
  try {
    bookingId = asBigIntId(bookingIdParam, 'bookingId');
  } catch {
    notFound();
  }

  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, userId: session.user.id },
    select: {
      id: true,
      afterSurveyCompletedAt: true,
      screening: {
        select: {
          startTime: true,
          endTime: true,
          screenId: true,
          movie: { select: { titleJa: true, posterImageUrl: true } },
          screen: { select: { conceptName: true } },
        },
      },
    },
  });
  if (!booking) notFound();

  const { screening } = booking;
  return {
    userId: session.user.id,
    bookingId,
    bookingIdText: bookingIdParam,
    demo: simulateEndParam === '1' && isDevToolsEnabled(),
    surveyCompleted: booking.afterSurveyCompletedAt != null,
    startTime: screening.startTime,
    endTime: screening.endTime,
    movie: {
      title: screening.movie.titleJa,
      poster: screening.movie.posterImageUrl,
      screen: screening.screen.conceptName,
      screenId: screening.screenId.toString(),
      timeLabel: `${formatJstTime(screening.startTime)}〜${formatJstTime(screening.endTime)}`,
    },
  };
}

export type AfterMovieContext = Awaited<ReturnType<typeof loadAfterMovieContext>>;
