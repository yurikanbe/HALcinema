import { after } from 'next/server';
import { jsonOk } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { listScreeningsWithSeats } from '@/lib/booking/screeningService';
import { notifyWaitlist, waitingScreeningIds } from '@/lib/booking/waitlist';

/** 予約できる上映回の一覧を返す（ログイン中は空き待ち中かも付ける） */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const [result, user] = await Promise.all([
    listScreeningsWithSeats(searchParams.get('movieId'), searchParams.get('date')),
    getSessionUser(),
  ]);
  const waiting = user
    ? await waitingScreeningIds(user.id, result.screenings.map((screening) => BigInt(screening.screeningId)))
    : new Set<string>();
  const screenings = result.screenings.map((screening) => ({ ...screening, waitlisted: waiting.has(screening.screeningId) }));
  // 期限切れの仮押さえで空いた席を、空き待ちの会員に知らせる
  const baseUrl = await appBaseUrl();
  after(() => notifyWaitlist({ baseUrl }).catch((error) => console.error('[waitlist]', error)));
  return jsonOk({ ...result, screenings });
}
