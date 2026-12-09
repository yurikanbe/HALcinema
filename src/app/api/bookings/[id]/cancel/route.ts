import { prisma } from '@/lib/prisma';
import { canAccessBooking } from '@/lib/api/bookingAccess';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId } from '@/lib/api/response';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** 予約をキャンセルする（本人のみ） */
export const POST = withInvalidId(async (request: Request, context: RouteContext) => {
  const { id } = await context.params;
  const bookingId = asBigIntId(id, 'id');
  const body = await request.json().catch(() => ({}));

  try {
    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { screening: true },
      });

      if (!existing || !(await canAccessBooking(existing, body))) throw new Error('予約が見つかりません');
      if (existing.status === 'CANCELLED') throw new Error('この予約はすでにキャンセルされています');
      if (existing.screening.startTime.getTime() - Date.now() < 24 * 60 * 60 * 1000) {
        throw new Error('キャンセルは上映開始の24時間前までです');
      }

      await tx.screeningSeatLock.deleteMany({
        where: { bookingId },
      });

      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          paymentStatus: existing.paymentStatus === 'COMPLETED' ? 'REFUNDED' : 'FAILED',
        },
        include: {
          bookingSeats: { include: { seat: true, ticketType: true } },
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });
    }, { timeout: 15000 });

    return jsonOk({ booking });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : 'キャンセルに失敗しました', 400);
  }
});
