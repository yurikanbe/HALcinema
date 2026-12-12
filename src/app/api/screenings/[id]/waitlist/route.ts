import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** 満席の上映回の空き待ちに登録する（会員のみ） */
export const POST = withInvalidId(async (_request: Request, context: RouteContext) => {
  const user = await getSessionUser();
  if (!user) return jsonError('空き待ちの登録にはログインが必要です', 401);
  const { id } = await context.params;
  const result = await joinWaitlist(user.id, asBigIntId(id, 'id'));
  if (!result.ok) return jsonError(result.error, 409);
  return jsonOk({ waitlisted: true });
});

/** 空き待ちを取り消す */
export const DELETE = withInvalidId(async (_request: Request, context: RouteContext) => {
  const user = await getSessionUser();
  if (!user) return jsonError('ログインが必要です', 401);
  const { id } = await context.params;
  await leaveWaitlist(user.id, asBigIntId(id, 'id'));
  return jsonOk({ waitlisted: false });
});
