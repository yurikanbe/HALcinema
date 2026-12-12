import { Prisma } from '@prisma/client';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { notifySeatMoveResponded } from '@/lib/booking/seatMoveNotify';
import { asBigIntId, optionalBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId, userMessage } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import {
  ensureRequesterBookingAllowsSeatMove,
  ensureScreeningAllowsSeatMove,
  ensureTargetBookingAllowsSeatMove,
  SeatMoveGuardError,
} from '@/lib/booking/seatMoveGuards';
import {
  addMinutes,
  cascadeCancelRequesterMoves,
  HOLD_MINUTES,
  ensureRequesterPendingBooking,
  linkPendingMovesToBooking,
  recalculateBookingTotalAmount,
  refundFullBookingOnTransferDecline,
  refundInactiveMoveFeesForBooking,
} from '@/lib/booking/seatMoveService';

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface RespondPayload {
  action?: 'decline' | 'approve_reseat' | 'approve_cancel';
  newSeatId?: string | number;
}

/** 届いた交換リクエストに応答する */
export const POST = withInvalidId(async (request: Request, context: RouteContext) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('交換リクエストに応答するにはログインしてください', 401);
  }

  const { id } = await context.params;
  const requestId = asBigIntId(id, 'id');

  let payload: RespondPayload;
  try {
    payload = await request.json();
  } catch {
    return jsonError('リクエストの形式が正しくありません', 400);
  }

  const newSeatId = payload.action === 'approve_reseat'
    ? optionalBigIntId(payload.newSeatId, 'newSeatId')
    : null;
  if (payload.action === 'approve_reseat' && !newSeatId) {
    return jsonError('別席への移動には newSeatId が必要です', 400);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const seatMoveRequest = await tx.seatMoveRequest.findUnique({
        where: { id: requestId },
        include: {
          targetBooking: { include: { screening: { select: { startTime: true, id: true } } } },
          requesterBooking: true,
          targetBookingSeat: true,
          requesterBookingSeat: true,
        },
      });
      if (!seatMoveRequest) throw new Error('リクエストが見つかりません');
      if (seatMoveRequest.targetBooking.userId !== sessionUser.id) {
        throw new Error('このリクエストの受信者ではありません');
      }
      if (seatMoveRequest.status !== 'PENDING') {
        throw new Error('このリクエストはすでに処理されています');
      }

      await ensureScreeningAllowsSeatMove(seatMoveRequest.screeningId);
      ensureTargetBookingAllowsSeatMove(seatMoveRequest.targetBooking.status);
      if (seatMoveRequest.requesterBooking) {
        ensureRequesterBookingAllowsSeatMove(seatMoveRequest.requesterBooking.status);
      }

      const screeningId = seatMoveRequest.screeningId;
      const requesterUserId = seatMoveRequest.requesterUserId;

      if (payload.action === 'decline') {
        await tx.seatMoveRequest.update({
          where: { id: requestId },
          data: { status: 'DECLINED', respondedAt: new Date() },
        });
        await cascadeCancelRequesterMoves(tx, {
          screeningId,
          requesterUserId,
          requesterBookingId: seatMoveRequest.requesterBookingId,
          excludeRequestId: requestId,
        });
        const refunded = await refundFullBookingOnTransferDecline(
          tx,
          seatMoveRequest.requesterBookingId,
        );
        return { declined: true, refunded };
      }

      if (!requesterUserId) {
        throw new Error('依頼者情報が見つかりません');
      }

      let requesterBookingId = seatMoveRequest.requesterBookingId;
      if (!requesterBookingId) {
        const pendingBooking = await ensureRequesterPendingBooking(tx, {
          userId: requesterUserId,
          screeningId,
        });
        requesterBookingId = pendingBooking.id;
        await tx.seatMoveRequest.update({
          where: { id: requestId },
          data: { requesterBookingId },
        });
        await linkPendingMovesToBooking(tx, {
          userId: requesterUserId,
          screeningId,
          bookingId: requesterBookingId,
        });
      }

      const requesterBooking = await tx.booking.findUnique({
        where: { id: requesterBookingId },
      });
      if (!requesterBooking) throw new Error('依頼者の予約が見つかりません');
      ensureRequesterBookingAllowsSeatMove(requesterBooking.status);

      const existingSeat = await tx.bookingSeat.findFirst({
        where: {
          bookingId: requesterBookingId,
          seatId: seatMoveRequest.targetBookingSeat.seatId,
        },
      });
      const receivedSeatData = {
        bookingId: requesterBookingId,
        ticketTypeId: seatMoveRequest.prepaidTicketTypeId ?? seatMoveRequest.targetBookingSeat.ticketTypeId,
        unitPrice: seatMoveRequest.prepaidUnitPrice ?? seatMoveRequest.targetBookingSeat.unitPrice,
      };
      // 譲ってキャンセルは、先約者の席の行をそのまま依頼者へ移す（消すとリクエストも一緒に消えるため）
      const receivedSeat =
        existingSeat ??
        (payload.action === 'approve_cancel'
          ? await tx.bookingSeat.update({
              where: { id: seatMoveRequest.targetBookingSeatId },
              data: receivedSeatData,
            })
          : await tx.bookingSeat.create({
              data: { ...receivedSeatData, screeningId, seatId: seatMoveRequest.targetBookingSeat.seatId },
            }));
      // 依頼者が受け取った席を記録する（仮予約を更新しても外さないため）
      await tx.seatMoveRequest.update({
        where: { id: requestId },
        data: { requesterBookingSeatId: receivedSeat.id },
      });

      // 決済済みの依頼者は席を確定で押さえる。未決済なら押さえ期限を延ばす（承認待ちの間に切れていても席を失わない）
      const requesterConfirmed = requesterBooking.status === 'CONFIRMED';
      const holdUntil = requesterConfirmed ? null : addMinutes(new Date(), HOLD_MINUTES);
      if (!requesterConfirmed) {
        await tx.booking.update({ where: { id: requesterBookingId }, data: { expiresAt: holdUntil } });
      }
      const lockStatus = requesterConfirmed ? ('CONFIRMED' as const) : ('HELD' as const);

      const heldLock = await tx.screeningSeatLock.findFirst({
        where: { screeningId, seatId: seatMoveRequest.targetBookingSeat.seatId },
      });
      if (heldLock) {
        await tx.screeningSeatLock.update({
          where: { id: heldLock.id },
          data: {
            bookingId: requesterBookingId,
            userId: requesterUserId,
            status: lockStatus,
            expiresAt: holdUntil,
          },
        });
      } else {
        await tx.screeningSeatLock.create({
          data: {
            screeningId,
            seatId: seatMoveRequest.targetBookingSeat.seatId,
            userId: requesterUserId,
            bookingId: requesterBookingId,
            status: lockStatus,
            expiresAt: holdUntil,
          },
        });
      }

      if (payload.action === 'approve_cancel') {
        await tx.screeningSeatLock.deleteMany({
          where: {
            bookingId: seatMoveRequest.targetBookingId,
            seatId: seatMoveRequest.targetBookingSeat.seatId,
          },
        });
        const remainingSeats = await tx.bookingSeat.count({
          where: { bookingId: seatMoveRequest.targetBookingId },
        });
        if (remainingSeats === 0) {
          await tx.booking.update({
            where: { id: seatMoveRequest.targetBookingId },
            data: {
              status: 'CANCELLED',
              cancelledAt: new Date(),
              paymentStatus:
                seatMoveRequest.targetBooking.paymentStatus === 'COMPLETED' ? 'REFUNDED' : 'FAILED',
            },
          });
        } else {
          const targetTotal = await tx.bookingSeat.aggregate({
            where: { bookingId: seatMoveRequest.targetBookingId },
            _sum: { unitPrice: true },
          });
          await tx.booking.update({
            where: { id: seatMoveRequest.targetBookingId },
            data: { totalAmount: targetTotal._sum.unitPrice ?? 0 },
          });
        }
      } else if (payload.action === 'approve_reseat' && newSeatId) {
        // 移動先は同じスクリーンの空いている席に限る
        const screening = await tx.screening.findUniqueOrThrow({ where: { id: screeningId }, select: { screenId: true } });
        const newSeat = await tx.seat.findFirst({ where: { id: newSeatId, screenId: screening.screenId } });
        if (!newSeat) throw new Error('選択した席が見つかりません');
        // 期限切れの押さえは空席として扱い、先に消しておく
        await tx.screeningSeatLock.deleteMany({
          where: { screeningId, seatId: newSeatId, status: 'HELD', expiresAt: { lt: new Date() } },
        });
        const takenLock = await tx.screeningSeatLock.findFirst({
          where: { screeningId, seatId: newSeatId },
        });
        if (takenLock) throw new Error('選択した席はすでに確保されています');

        await tx.bookingSeat.update({
          where: { id: seatMoveRequest.targetBookingSeatId },
          data: { seatId: newSeatId },
        });
        // 譲った側の移動先の席を、元の予約と同じ状態で押さえる
        const targetBooking = seatMoveRequest.targetBooking;
        const confirmed = targetBooking.status === 'CONFIRMED';
        await tx.screeningSeatLock.create({
          data: {
            screeningId,
            seatId: newSeatId,
            userId: targetBooking.userId,
            bookingId: targetBooking.id,
            status: confirmed ? 'CONFIRMED' : 'HELD',
            expiresAt: confirmed ? null : targetBooking.expiresAt,
          },
        });
      } else {
        throw new Error('無効な操作です');
      }

      await tx.seatMoveRequest.update({
        where: { id: requestId },
        data: { status: 'APPROVED', respondedAt: new Date() },
      });
      await cascadeCancelRequesterMoves(tx, {
        screeningId,
        requesterUserId,
        requesterBookingId,
        excludeRequestId: requestId,
      });
      // 承認済みにしてから合計を出す（前払い分を受け取った席と二重に数えない）
      await recalculateBookingTotalAmount(tx, requesterBookingId);
      const refunded = await refundInactiveMoveFeesForBooking(tx, requesterBookingId);

      return { approved: true, requesterBookingId: requesterBookingId.toString(), refunded };
    }, { timeout: 15000 });

    // 依頼したお客様への結果の通知は応答を返したあとに送る
    const baseUrl = await appBaseUrl();
    if ('approved' in result) {
      after(() => notifySeatMoveResponded(requestId, 'approved', 0, baseUrl));
    } else {
      after(() => notifySeatMoveResponded(requestId, 'declined', result.refunded, baseUrl));
    }
    return jsonOk(result);
  } catch (error) {
    if (error instanceof SeatMoveGuardError) {
      return jsonError(error.message, error.status);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return jsonError('選択した席はすでに確保されています', 409);
    }
    return jsonError(userMessage(error, 'リクエストの処理に失敗しました'), 400);
  }
});
