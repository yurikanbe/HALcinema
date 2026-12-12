import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { notifyWaitlist } from '@/lib/booking/waitlist';
import { canAccessBooking } from '@/lib/booking/bookingAccess';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId, userMessage } from '@/lib/api/response';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// 決済済みの予約をキャンセルできる期限（上映開始の何時間前まで）
const PAID_CANCEL_DEADLINE_MS = 24 * 60 * 60 * 1000;

/** 予約をキャンセルする（本人のみ。未決済の仮予約はいつでも取り消せる） */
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
      const paid = existing.paymentStatus === 'COMPLETED';
      if (paid && existing.screening.startTime.getTime() - Date.now() < PAID_CANCEL_DEADLINE_MS) {
        throw new Error('キャンセルは上映開始の24時間前までです');
      }
      const now = new Date();

      await tx.screeningSeatLock.deleteMany({
        where: { bookingId },
      });
      // この予約の席への依頼と、この予約から出した依頼で、返事を待っているものは取り消す
      await tx.seatMoveRequest.updateMany({
        where: { status: 'PENDING', OR: [{ targetBookingId: bookingId }, { requesterBookingId: bookingId }] },
        data: { status: 'CANCELLED', respondedAt: now },
      });
      // 受け取り前の館内注文も取り消す
      await tx.concessionOrder.updateMany({
        where: { bookingId, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });

      return tx.booking.update({
        where: { id: bookingId },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          paymentStatus: paid ? 'REFUNDED' : 'FAILED',
        },
        include: {
          bookingSeats: { include: { seat: true, ticketType: true } },
          payments: { orderBy: { createdAt: 'desc' } },
        },
      });
    }, { timeout: 15000 });

    // 空いた席を、空き待ちの会員に知らせる
    const baseUrl = await appBaseUrl();
    after(() => notifyWaitlist({ baseUrl }).catch((error) => console.error('[waitlist]', error)));
    return jsonOk({ booking });
  } catch (error) {
    return jsonError(userMessage(error, 'キャンセルに失敗しました'), 400);
  }
});
