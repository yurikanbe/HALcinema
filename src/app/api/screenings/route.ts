import { jsonOk } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { listScreeningsWithSeats } from '@/lib/booking/screeningService';
import { waitingScreeningIds } from '@/lib/booking/waitlist';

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
  return jsonOk({ ...result, screenings });
}
