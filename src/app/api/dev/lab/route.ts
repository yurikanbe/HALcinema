import { prisma } from '@/lib/prisma';
import { jsonError, jsonOk } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { DEV_DEMO_ACCOUNTS, DEV_DEMO_PASSWORD } from '@/lib/dev/tools';
import { canUseDevTools, ensureDemoUsers } from '@/lib/dev/demoUsers';
import { formatJstIsoDate, formatJstTime } from '@/lib/jstDate';

const THEATER_ID_BY_NAME: Record<string, string> = {
  'Starry Theater': 'starry',
  'Abyss Theater': 'abyss',
  'Cyber Theater': 'cyber',
};

const FORMAT_LABEL: Record<string, string> = {
  SUBTITLED: '字幕',
  DUBBED: '吹替',
  ORIGINAL: 'オリジナル',
};

/** 開発用：デモの状態を返す */
export async function GET() {
  if (!(await canUseDevTools())) {
    return jsonError('見つかりません', 404);
  }

  await ensureDemoUsers();

  const sessionUser = await getSessionUser();
  const now = new Date();

  const demoUsers = await prisma.user.findMany({
    where: { email: { in: DEV_DEMO_ACCOUNTS.map((account) => account.email) } },
    orderBy: { email: 'asc' },
    include: {
      bookings: {
        where: {
          status: { in: ['PENDING', 'CONFIRMED'] },
          screening: { startTime: { gt: now } },
        },
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: {
          screening: {
            include: {
              movie: true,
              screen: { include: { theater: true } },
            },
          },
          bookingSeats: { include: { seat: true } },
          requestedSeatMoves: { where: { status: 'PENDING' } },
          targetedSeatMoves: { where: { status: 'PENDING' } },
        },
      },
    },
  });

  // 上映終了デモに使う、ログイン中の会員の決済済み予約（上映済みも含む）
  const afterDemoBookings = sessionUser
    ? await prisma.booking.findMany({
        where: { userId: sessionUser.id, status: 'CONFIRMED', isSecondMovie: false },
        orderBy: { screening: { startTime: 'desc' } },
        take: 6,
        select: {
          id: true,
          screening: { select: { startTime: true, movie: { select: { titleJa: true } } } },
          bookingSeats: { select: { seat: { select: { rowLabel: true, seatNumber: true } } } },
        },
      })
    : [];

  const screenings = await prisma.screening.findMany({
    where: { status: 'SCHEDULED', startTime: { gt: now } },
    orderBy: { startTime: 'asc' },
    take: 8,
    include: {
      movie: true,
      screen: { include: { theater: true } },
    },
  });

  return jsonOk({
    password: DEV_DEMO_PASSWORD,
    currentUser: sessionUser,
    demoUsers: demoUsers.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      hint: DEV_DEMO_ACCOUNTS.find((account) => account.email === user.email)?.hint ?? '',
      bookings: user.bookings.map((booking) => ({
        id: booking.id,
        bookingNumber: booking.bookingNumber,
        status: booking.status,
        movieTitle: booking.screening.movie.titleJa,
        startTime: booking.screening.startTime.toISOString(),
        seats: booking.bookingSeats.map(
          (seat) => `${seat.seat.rowLabel}${seat.seat.seatNumber}`,
        ),
        pendingOutgoing: booking.requestedSeatMoves.length,
        pendingIncoming: booking.targetedSeatMoves.length,
      })),
    })),
    afterDemoBookings: afterDemoBookings.map((booking) => ({
      id: booking.id.toString(),
      movieTitle: booking.screening.movie.titleJa,
      startTime: `${formatJstIsoDate(booking.screening.startTime)} ${formatJstTime(booking.screening.startTime)}`,
      seats: booking.bookingSeats.map(({ seat }) => `${seat.rowLabel}${seat.seatNumber}`),
    })),
    screenings: screenings.map((screening) => {
      const theaterName = screening.screen.theater?.name ?? '';
      const theaterId = THEATER_ID_BY_NAME[theaterName] ?? 'starry';
      const date = formatJstIsoDate(screening.startTime);
      const time = formatJstTime(screening.startTime);
      const format = FORMAT_LABEL[screening.format] ?? screening.format;

      return {
        id: screening.id.toString(),
        movieId: screening.movie.slug,
        movieTitle: screening.movie.titleJa,
        theaterId,
        screen: `Screen ${screening.screen.screenNumber}`,
        time,
        date,
        format,
        startTime: screening.startTime.toISOString(),
        reserveUrl: `/reserve?movieId=${encodeURIComponent(screening.movie.slug)}&theater=${theaterId}&screen=${encodeURIComponent(`Screen ${screening.screen.screenNumber}`)}&time=${encodeURIComponent(time)}&date=${date}&format=${encodeURIComponent(format)}`,
      };
    }),
  });
}

/** 開発用：デモ会員を作り直す */
export async function POST() {
  if (!(await canUseDevTools())) {
    return jsonError('見つかりません', 404);
  }

  await ensureDemoUsers(prisma, { resetPassword: true });
  return jsonOk({ ok: true });
}
