import { jsonOk } from '@/lib/api/response';
import { listScreeningsWithSeats } from '@/lib/booking/screeningService';

/** 予約できる上映回の一覧を返す */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const result = await listScreeningsWithSeats(searchParams.get('movieId'), searchParams.get('date'));
  return jsonOk(result);
}
