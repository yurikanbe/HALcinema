import { getAdminUser } from '@/lib/admin/session';
import { parsePeriod, presets, daysBetween } from '../period';
import { getSalesSummary } from '../summary';

/** 指定期間の作品別売上の CSV（売上の多い順・全作品）。運営管理者のみ */
export async function GET(request: Request) {
  // 先頭で権限チェック（運営管理者だけがダウンロードできる）
  const user = await getAdminUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (user.role !== 'ADMIN') return new Response('Forbidden', { status: 403 });

  const url = new URL(request.url);
  const parsed = parsePeriod(url.searchParams.get('from'), url.searchParams.get('to'));
  const month = presets().month;
  const from = parsed.from || month.from;
  const to = parsed.to || month.to;
  if (from > to || daysBetween(from, to) > 800) return new Response('Bad Request', { status: 400 });

  const { byMovie } = await getSalesSummary(from, to);
  /** CSV の1セルを作る（必要なら引用符で囲む） */
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['順位', '作品名', '予約件数', '売上（円）'], ...byMovie.map((m, i) => [i + 1, m.title, m.count, m.sales])];
  // Excel で文字化けしないよう、先頭に BOM を付ける
  const body = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="sales_${from}_${to}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
