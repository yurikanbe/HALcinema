import { getAdminUser } from '@/lib/admin/session';
import { can } from '@/lib/admin/permissions';
import { parsePeriod, presets, daysBetween } from '../period';
import { getSalesSummary } from '../summary';
import { csvResponse, toCsv } from '@/lib/admin/csv';

/** 指定期間の作品別売上の CSV（売上の多い順・全作品）。売上を見る権限が必要 */
export async function GET(request: Request) {
  // 先頭で権限チェック（売上を見る権限がある人だけがダウンロードできる）
  const user = await getAdminUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!can(user, 'sales.view')) return new Response('Forbidden', { status: 403 });

  const url = new URL(request.url);
  const parsed = parsePeriod(url.searchParams.get('from'), url.searchParams.get('to'));
  const month = presets().month;
  const from = parsed.from || month.from;
  const to = parsed.to || month.to;
  if (from > to || daysBetween(from, to) > 800) return new Response('Bad Request', { status: 400 });

  const { byMovie } = await getSalesSummary(from, to);
  const rows = [['順位', '作品名', '予約件数', '売上（円）'], ...byMovie.map((m, i) => [i + 1, m.title, m.count, m.sales])];
  return csvResponse(toCsv(rows), `sales_${from}_${to}.csv`);
}
