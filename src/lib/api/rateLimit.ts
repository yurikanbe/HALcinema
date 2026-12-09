import { headers } from 'next/headers';

// 接続元ごとのリクエスト時刻（サーバーのメモリ上。再起動で消える簡易版）
const hits = new Map<string, number[]>();
let lastSweep = 0;

/** 古い記録を時々まとめて消す */
function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, times] of hits) {
    if (times.every((t) => now - t > windowMs)) hits.delete(key);
  }
}

/** 一定時間内の回数が上限以内なら true（超えたら false） */
export function allowRequest(key: string, limit: number, windowMs: number): boolean {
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

/** リクエスト元の IP アドレス（取れなければ unknown） */
export async function clientIp(source?: Headers): Promise<string> {
  const h = source ?? (await headers());
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

export const TOO_MANY_REQUESTS = '短時間にリクエストが集中しています。しばらく待ってからもう一度お試しください。';
