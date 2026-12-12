import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { notifySeatMoveRequested } from '@/lib/booking/seatMoveNotify';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId, userMessage } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import {
  ensureScreeningAllowsSeatMove,
  ensureTargetBookingAllowsSeatMove,
  SeatMoveGuardError,
} from '@/lib/booking/seatMoveGuards';
import { loadPrices } from '@/lib/booking/pricing';

interface CreateSeatMoveRequestPayload {
  screeningId?: string | number;
  targetBookingSeatId?: string | number;
}

/** 交換リクエストを返却用の形にする */
function serializeSeatMoveRequest(request: {
  id: bigint;
  status: string;
  fee: number;
  cashbackAmount: number;
  requestedAt: Date;
  respondedAt: Date | null;
  screeningId: bigint;
  requesterBookingId: bigint | null;
  targetBookingSeat: { id: bigint; seat: { rowLabel: string; seatNumber: number } };
}) {
  return {
    id: request.id.toString(),
    status: request.status,
    fee: request.fee,
    cashbackAmount: request.cashbackAmount,
    requestedAt: request.requestedAt.toISOString(),
    respondedAt: request.respondedAt?.toISOString() ?? null,
    screeningId: request.screeningId.toString(),
    requesterBookingId: request.requesterBookingId?.toString() ?? null,
    targetBookingSeatId: request.targetBookingSeat.id.toString(),
    seatLabel: `${request.targetBookingSeat.seat.rowLabel}${request.targetBookingSeat.seat.seatNumber}`,
  };
}

/** 上映回で送った交換リクエストの一覧を返す */
export const GET = withInvalidId(async (request: Request) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('交換リクエストを確認するにはログインしてください', 401);
  }

  const { searchParams } = new URL(request.url);
  const screeningIdParam = searchParams.get('screeningId');
  if (!screeningIdParam) {
    return jsonError('上映回を指定してください', 400);
  }

  const screeningId = asBigIntId(screeningIdParam, 'screeningId');

  const requests = await prisma.seatMoveRequest.findMany({
    where: {
      requesterUserId: sessionUser.id,
      screeningId,
      status: { in: ['PENDING', 'APPROVED', 'DECLINED', 'CANCELLED', 'EXPIRED'] },
    },
    include: {
      targetBookingSeat: { include: { seat: true } },
    },
    orderBy: { requestedAt: 'asc' },
  });

  const pendingBooking = await prisma.booking.findFirst({
    where: {
      userId: sessionUser.id,
      screeningId,
      status: 'PENDING',
      paymentStatus: 'UNPAID',
    },
    include: {
      // 交換の承諾で受け取った席だけ（予約確定の処理中に入る、自分で選んだ席は含めない）
      bookingSeats: {
        where: { requesterSeatMoveRequests: { some: { status: 'APPROVED' } } },
        include: { seat: true, ticketType: true },
      },
    },
  });

  const otherPendingMoves = await prisma.seatMoveRequest.findMany({
    where: {
      screeningId,
      status: 'PENDING',
      NOT: { requesterUserId: sessionUser.id },
    },
    include: {
      targetBookingSeat: { include: { seat: true } },
    },
  });

  const blockedSeatLabels = otherPendingMoves.map(
    (move) => `${move.targetBookingSeat.seat.rowLabel}${move.targetBookingSeat.seat.seatNumber}`,
  );

  return jsonOk({
    requests: requests.map(serializeSeatMoveRequest),
    blockedSeatLabels,
    pendingBooking: pendingBooking
      ? {
          id: pendingBooking.id.toString(),
          bookingSeats: pendingBooking.bookingSeats.map((seat) => ({
            id: seat.id.toString(),
            seatLabel: `${seat.seat.rowLabel}${seat.seat.seatNumber}`,
            unitPrice: seat.unitPrice,
            ticketType: { nameJa: seat.ticketType.nameJa },
          })),
        }
      : null,
  });
});

/** 交換リクエストを送る */
export const POST = withInvalidId(async (request: Request) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('交換リクエストを送るにはログインしてください', 401);
  }

  let payload: CreateSeatMoveRequestPayload;
  try {
    payload = await request.json();
  } catch {
    return jsonError('リクエストの形式が正しくありません', 400);
  }

  let screeningId: bigint;
  let targetBookingSeatId: bigint;
  try {
    screeningId = asBigIntId(payload.screeningId, 'screeningId');
    targetBookingSeatId = asBigIntId(payload.targetBookingSeatId, 'targetBookingSeatId');
  } catch (error) {
    return jsonError(userMessage(error, 'リクエストの形式が正しくありません'), 400);
  }

  try {
    await ensureScreeningAllowsSeatMove(screeningId);
  } catch (error) {
    if (error instanceof SeatMoveGuardError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }

  const targetBookingSeat = await prisma.bookingSeat.findUnique({
    where: { id: targetBookingSeatId },
    include: { booking: true, seat: true },
  });
  if (!targetBookingSeat || targetBookingSeat.booking.status === 'CANCELLED') {
    return jsonError('対象の席が見つかりません', 404);
  }
  if (targetBookingSeat.screeningId !== screeningId) {
    return jsonError('対象の席はこの上映回に属していません', 400);
  }

  try {
    ensureTargetBookingAllowsSeatMove(targetBookingSeat.booking.status);
    await ensureScreeningAllowsSeatMove(targetBookingSeat.screeningId);
  } catch (error) {
    if (error instanceof SeatMoveGuardError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }

  if (targetBookingSeat.booking.userId === sessionUser.id) {
    return jsonError('ご自身の席には交換リクエストを送れません', 400);
  }

  // 手数料・キャッシュバックは管理画面の料金設定の値を記録する
  const prices = await loadPrices();
  // 同じ席への依頼が同時に届いても1件だけ通すよう、対象の席の行をロックしてから確かめて作る
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM booking_seats WHERE id = ${targetBookingSeatId} FOR UPDATE`;
    const pending = await tx.seatMoveRequest.findFirst({
      where: { targetBookingSeatId, status: 'PENDING' },
      select: { requesterUserId: true },
    });
    if (pending) {
      return {
        ok: false as const,
        error:
          pending.requesterUserId === sessionUser.id
            ? 'この席への交換リクエストはすでに送信済みです'
            : 'この席にはすでに交換リクエストが入っています',
      };
    }
    const created = await tx.seatMoveRequest.create({
      data: {
        requesterUserId: sessionUser.id,
        screeningId,
        targetBookingSeatId,
        targetBookingId: targetBookingSeat.bookingId,
        requesterBookingId: null,
        requesterBookingSeatId: null,
        fee: prices.seatMoveFee,
        cashbackAmount: prices.seatMoveCashback,
        status: 'PENDING',
      },
      include: {
        targetBookingSeat: { include: { seat: true } },
      },
    });
    return { ok: true as const, created };
  });
  if (!result.ok) return jsonError(result.error, 409);
  const seatMoveRequest = result.created;
  // 席の持ち主への通知は応答を返したあとに送る
  const baseUrl = await appBaseUrl();
  after(() => notifySeatMoveRequested(seatMoveRequest.id, baseUrl));

  return jsonOk({ seatMoveRequest: serializeSeatMoveRequest(seatMoveRequest) }, { status: 201 });
});
