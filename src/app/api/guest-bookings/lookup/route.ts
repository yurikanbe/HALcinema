import { prisma } from '@/lib/prisma';
import { jsonError, jsonOk } from '@/lib/api/response';
import { allowRequest, clientIp, TOO_MANY_REQUESTS } from '@/lib/api/rateLimit';

/** ゲスト予約を予約番号とメールアドレスで探す */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const bookingNumber = typeof body?.bookingNumber === 'string' ? body.bookingNumber.trim() : '';
  const guestEmail = typeof body?.guestEmail === 'string' ? body.guestEmail.trim() : '';

  if (!bookingNumber || !guestEmail) {
    return jsonError('予約番号とメールアドレスを入力してください', 400);
  }
  // 予約番号の総当たりを防ぐ（10分に10回まで）
  if (!(await allowRequest(`guest-lookup:${await clientIp(request.headers)}`, 10, 10 * 60 * 1000))) {
    return jsonError(TOO_MANY_REQUESTS, 429);
  }

  const booking = await prisma.booking.findFirst({
    // 予約時の入力と大文字・小文字が違っても見つける
    where: { bookingNumber, guestEmail: { equals: guestEmail, mode: 'insensitive' } },
    include: {
      screening: {
        include: {
          movie: true,
          screen: {
            include: { theater: true },
          },
        },
      },
      bookingSeats: {
        include: {
          seat: true,
          ticketType: true,
        },
      },
      payments: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  // どちらの項目が誤りかは漏らさず、共通のメッセージで返す
  if (!booking) {
    return jsonError('予約が見つかりません', 404);
  }

  return jsonOk({ booking });
}
