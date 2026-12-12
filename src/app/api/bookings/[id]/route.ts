import { prisma } from '@/lib/prisma';
import { canAccessBooking } from '@/lib/booking/bookingAccess';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId } from '@/lib/api/response';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** 予約の詳細を返す（本人のみ） */
export const GET = withInvalidId(async (_request: Request, context: RouteContext) => {
  const { id } = await context.params;
  const bookingId = asBigIntId(id, 'id');

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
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
      requestedSeatMoves: {
        include: {
          targetBookingSeat: { include: { seat: true } },
          requesterBookingSeat: { include: { seat: true } },
        },
        orderBy: { requestedAt: 'desc' },
      },
      targetedSeatMoves: {
        include: {
          targetBookingSeat: { include: { seat: true } },
          requesterBookingSeat: { include: { seat: true } },
        },
        orderBy: { requestedAt: 'desc' },
      },
    },
  });

  // 本人以外には存在も知らせない（ゲストは /api/guest-bookings/lookup を使う）
  if (!booking || !(await canAccessBooking(booking))) {
    return jsonError('予約が見つかりません', 404);
  }

  return jsonOk({ booking });
});
