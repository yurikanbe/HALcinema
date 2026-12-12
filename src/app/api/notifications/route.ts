import { prisma } from '@/lib/prisma';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { loadNotifications } from '@/lib/account/notifications';

/** 通知の一覧を返す */
export const GET = withInvalidId(async (request: Request) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('通知の確認にはログインが必要です', 401);
  }

  const { searchParams } = new URL(request.url);
  const simulateBookingIdParam = searchParams.get('simulateBookingId');

  return jsonOk(
    await loadNotifications(
      sessionUser.id,
      simulateBookingIdParam ? asBigIntId(simulateBookingIdParam, 'simulateBookingId') : undefined,
    ),
  );
});

/** 通知を既読にする */
export const PATCH = withInvalidId(async (request: Request) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('ログインが必要です', 401);
  }

  let payload: { id?: string | number; markAllRead?: boolean };
  try {
    payload = await request.json();
  } catch {
    return jsonError('リクエストの形式が正しくありません', 400);
  }

  const now = new Date();

  if (payload.markAllRead) {
    await prisma.userNotification.updateMany({
      where: { userId: sessionUser.id, readAt: null },
      data: { readAt: now },
    });
    return jsonOk({ ok: true });
  }

  if (!payload.id) {
    return jsonError('通知の指定が正しくありません', 400);
  }

  const id = asBigIntId(payload.id, 'id');
  const updated = await prisma.userNotification.updateMany({
    where: { id, userId: sessionUser.id },
    data: { readAt: now },
  });
  if (updated.count === 0) {
    return jsonError('通知が見つかりません', 404);
  }

  return jsonOk({ ok: true });
});
