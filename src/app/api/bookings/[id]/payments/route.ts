import { Prisma } from '@prisma/client';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { canAccessBooking } from '@/lib/booking/bookingAccess';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId, userMessage } from '@/lib/api/response';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { sendBookingConfirmation } from '@/lib/booking/bookingMail';
import { buildTicketCode } from '@/lib/booking/ticketCode';
import { buildTicketQr } from '@/lib/booking/ticketQr';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** 予約の決済を確定する（本人のみ） */
export const POST = withInvalidId(async (request: Request, context: RouteContext) => {
  const { id } = await context.params;
  const bookingId = asBigIntId(id, 'id');
  const body = await request.json().catch(() => ({}));
  const method = body?.method === 'QR' ? 'QR' : 'CREDIT_CARD';
  const provider = typeof body?.provider === 'string' ? body.provider : 'mock';
  const providerTransactionId =
    typeof body?.providerTransactionId === 'string'
      ? body.providerTransactionId
      : `mock_${crypto.randomUUID()}`;

  try {
    const booking = await prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          bookingSeats: true,
          screening: { select: { startTime: true } },
        },
      });

      if (!existing || !(await canAccessBooking(existing, body))) throw new Error('予約が見つかりません');
      if (existing.status === 'CANCELLED' || existing.status === 'EXPIRED') {
        throw new Error('この予約は決済できません');
      }
      if (existing.paymentStatus === 'COMPLETED') {
        throw new Error('この予約はすでに決済済みです。');
      }
      if (existing.screening.startTime <= new Date()) {
        throw new Error('上映開始後は決済できません。');
      }
      if (existing.expiresAt && existing.expiresAt < new Date()) {
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: 'EXPIRED', paymentStatus: 'FAILED' },
        });
        await tx.screeningSeatLock.deleteMany({
          where: { bookingId, status: 'HELD' },
        });
        // throw すると期限切れの更新も取り消されるので、確定させてから断る
        return null;
      }

      // 二重に決済しないよう、未決済のときだけ確定へ進める（同時の2回目はここで止まる）
      const claimed = await tx.booking.updateMany({
        where: { id: bookingId, paymentStatus: { not: 'COMPLETED' }, status: { notIn: ['CANCELLED', 'EXPIRED'] } },
        data: { paymentStatus: 'COMPLETED' },
      });
      if (claimed.count === 0) throw new Error('この予約はすでに決済済みです。');

      await tx.payment.create({
        data: {
          bookingId,
          provider,
          providerTransactionId,
          method,
          amount: existing.totalAmount,
          status: 'COMPLETED',
          paidAt: new Date(),
        },
      });

      await tx.screeningSeatLock.updateMany({
        where: { bookingId },
        data: { status: 'CONFIRMED', expiresAt: null },
      });

      return tx.booking.update({
        where: { id: bookingId },
        data: {
          paymentMethod: method,
          paymentStatus: 'COMPLETED',
          status: 'CONFIRMED',
          expiresAt: null,
        },
        include: {
          bookingSeats: { include: { seat: true, ticketType: true } },
          payments: { orderBy: { createdAt: 'desc' } },
          screening: { include: { movie: true, screen: { include: { theater: true } } } },
        },
      });
    }, { timeout: 15000 });

    if (!booking) return jsonError('座席の確保期限が切れました。もう一度お選びください', 400);
    // 確定メールは応答を返したあとに送る
    const baseUrl = await appBaseUrl();
    after(() => sendBookingConfirmation(bookingId, baseUrl));
    // QR の図形もサーバーで作って返す（画面で QR のライブラリを読み込まない）
    return jsonOk({ booking, ticketQr: buildTicketQr(buildTicketCode(booking.bookingNumber)) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return jsonError('この決済はすでに処理されています', 409);
    }
    return jsonError(userMessage(error, '決済に失敗しました'), 400);
  }
});
