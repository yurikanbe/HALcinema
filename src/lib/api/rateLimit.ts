import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';

// DB に届かないときの予備（サーバーのメモリ上。再起動で消える）
const hits = new Map<string, number[]>();
let lastSweep = 0;
// 古い回数の記録を DB から消す割合（呼び出し 100 回に 1 回程度）
const DB_SWEEP_RATE = 0.01;

/** 古い記録を時々まとめて消す */
function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, times] of hits) {
    if (times.every((t) => now - t > windowMs)) hits.delete(key);
  }
}

/** メモリ上で数える回数制限（上限以内なら true） */
export function allowRequestInMemory(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  sweep(now, windowMs);
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

/** 一定時間内の回数が上限以内なら true（DB で数えるので、サーバーが複数台でも再起動しても効く） */
export async function allowRequest(key: string, limit: number, windowMs: number): Promise<boolean> {
  try {
    // 期間が過ぎていれば 1 から数え直し、そうでなければ 1 足す（1回の問い合わせで済ませる）
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO rate_limits (key, count, reset_at)
      VALUES (${key}, 1, now() + (${windowMs}::int * interval '1 millisecond'))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING count`;
    if (Math.random() < DB_SWEEP_RATE) {
      prisma.$executeRaw`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'`.catch(() => {});
    }
    return Number(rows[0]?.count ?? 0) <= limit;
  } catch (error) {
    console.error('[rateLimit] DB で数えられないため、メモリで数えます', error);
    return allowRequestInMemory(key, limit, windowMs);
  }
}

/** 期間を過ぎて1日たった回数の記録を消し、消した件数を返す（定期処理から呼ぶ） */
export async function sweepRateLimits(): Promise<number> {
  return prisma.$executeRaw`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'`;
}

/** リクエスト元の IP アドレス（取れなければ unknown） */
export async function clientIp(source?: Headers): Promise<string> {
  const h = source ?? (await headers());
  // 先頭はお客様側で書き換えられるので、手前のプロキシが付けた値（x-real-ip・末尾）を使う
  const realIp = h.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = h.get('x-forwarded-for')?.split(',').map((v) => v.trim()).filter(Boolean);
  return forwarded?.at(-1) || 'unknown';
}

export const TOO_MANY_REQUESTS = '短時間にリクエストが集中しています。しばらく待ってからもう一度お試しください。';
