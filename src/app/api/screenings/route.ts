import { jsonOk } from '@/lib/api/response';
import { listScreeningsWithSeats } from '@/lib/api/screeningService';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const result = await listScreeningsWithSeats(searchParams.get('movieId'), searchParams.get('date'));
  return jsonOk(result);
}
