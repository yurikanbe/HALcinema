import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';

/**
 * 一斉に送るメールの送信待ち（mail_outbox）。
 * 宛先ごとに1件ずつ積み、1回に送る件数と同時に送る数を絞って少しずつ送る。
 * 失敗したら時間をおいて送り直すので、積んだメールは全員に届くまで送り続ける。
 * 上映中止・リマインド・空席のお知らせは、お知らせの一斉配信より先に送る。
 */

export type MailCategory = 'announcement' | 'screening_cancel' | 'reminder' | 'waitlist';

export interface QueuedMail {
  to: string;
  subject: string;
  text: string;
  html?: string | null;
  category: MailCategory;
  /** 元になったお知らせ・上映などの ID（送信状況の集計に使う） */
  refId?: string | null;
  /** 画面に出す補足（上映中止のメールなら予約番号） */
  label?: string | null;
  /** この時刻を過ぎたら送らない（上映の開始時刻など） */
  expiresAt?: Date | null;
}

/** 種類ごとの送る順番（小さいほど先に送る） */
export const MAIL_PRIORITY: Record<MailCategory, number> = {
  screening_cancel: 0,
  reminder: 1,
  waitlist: 1,
  announcement: 2,
};

/** 環境変数の正の整数（なければ既定値） */
function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** 送信の上限（環境変数で変えられる） */
export function mailQueueLimits() {
  return {
    /** 1回に取り出す件数 */
    batchSize: envInt('MAIL_BATCH_SIZE', 50),
    /** 同時に送る数（Gmail の同時接続数に合わせる） */
    concurrency: envInt('MAIL_CONCURRENCY', 3),
    /** 1時間に送る上限（未設定なら上限なし。Gmail は1日500通まで） */
    hourlyLimit: process.env.MAIL_HOURLY_LIMIT ? envInt('MAIL_HOURLY_LIMIT', 0) || null : null,
  };
}

/** 送り直す回数の上限（これを超えたら「送信できなかった」にする） */
export const MAIL_MAX_ATTEMPTS = 8;

/** 送り直すまでの待ち時間（分）。n 回目に失敗したら n 番目の値だけ待つ。合計でおよそ22時間 */
const RETRY_DELAY_MINUTES = [1, 5, 15, 60, 180, 360, 720];

/** 1回の処理にかけてよい時間（これを過ぎたら残りは次の実行で送る） */
const DEFAULT_TIME_BUDGET_MS = 20_000;

/** 送信中のまま止まったとみなすまでの時間（分） */
const STALE_LOCK_MINUTES = 10;

/** 1時間の上限を数えるときに、送信処理を1本ずつにするためのロックの番号 */
const QUEUE_LOCK_KEY = 72_610_001;

/** 1回の createMany で入れる件数 */
const INSERT_CHUNK = 1000;

/** n 回目の失敗のあと、送り直すまでの時間（ミリ秒） */
export function retryDelayMs(attempts: number): number {
  const index = Math.min(Math.max(attempts, 1), RETRY_DELAY_MINUTES.length) - 1;
  return RETRY_DELAY_MINUTES[index] * 60_000;
}

/** 失敗したメールの次の状態（上限に達したら FAILED、まだなら時間をおいて PENDING） */
export function nextStateAfterFailure(attempts: number, now: Date): { status: 'PENDING' | 'FAILED'; nextAttemptAt: Date } {
  if (attempts >= MAIL_MAX_ATTEMPTS) return { status: 'FAILED', nextAttemptAt: now };
  return { status: 'PENDING', nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)) };
}

/** 配列を size 件ずつに分ける */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/** 同時に limit 個までに絞って順に実行する（結果は items と同じ順） */
export async function mapWithConcurrency<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  /** 空いたら次の1件を取って実行する */
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, worker));
  return results;
}

/** メールを送信待ちに積む（トランザクションの中でも使える）。積んだ件数を返す */
export async function enqueueMails(mails: readonly QueuedMail[], tx: Prisma.TransactionClient = prisma): Promise<number> {
  const rows = mails
    .filter((m) => m.to.trim())
    .map((m) => ({
      toAddress: m.to.trim().slice(0, 255),
      subject: m.subject.slice(0, 255),
      textBody: m.text,
      htmlBody: m.html ?? null,
      category: m.category,
      refId: m.refId?.slice(0, 40) ?? null,
      label: m.label?.slice(0, 100) ?? null,
      expiresAt: m.expiresAt ?? null,
    }));
  for (const part of chunk(rows, INSERT_CHUNK)) await tx.mailOutbox.createMany({ data: part });
  return rows.length;
}

interface ClaimedMail {
  id: bigint;
  toAddress: string;
  subject: string;
  textBody: string;
  htmlBody: string | null;
  attempts: number;
}

/** 送る順番が来たメールを limit 件取り出して「送信中」にする（急ぎの種類から。同時に動いても同じメールは取り出さない。送信中のまま止まったものも取り出す） */
async function claimBatch(db: Prisma.TransactionClient, limit: number): Promise<ClaimedMail[]> {
  return db.$queryRaw<ClaimedMail[]>`
    UPDATE "mail_outbox"
    SET "status" = 'SENDING', "locked_at" = NOW(), "attempts" = "attempts" + 1
    WHERE "id" IN (
      SELECT "id" FROM "mail_outbox"
      WHERE (("status" = 'PENDING' AND "next_attempt_at" <= NOW())
          OR ("status" = 'SENDING' AND "locked_at" < NOW() - INTERVAL '10 minutes' AND "attempts" < ${MAIL_MAX_ATTEMPTS}))
        AND ("expires_at" IS NULL OR "expires_at" > NOW())
      ORDER BY CASE "category"
          WHEN 'screening_cancel' THEN ${MAIL_PRIORITY.screening_cancel}
          WHEN 'reminder' THEN ${MAIL_PRIORITY.reminder}
          WHEN 'waitlist' THEN ${MAIL_PRIORITY.waitlist}
          ELSE ${MAIL_PRIORITY.announcement}
        END, "id"
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "to_address" AS "toAddress", "subject", "text_body" AS "textBody", "html_body" AS "htmlBody", "attempts"`;
}

/** 1時間の上限から今回取り出してよい件数を決めて取り出す（数えるのと取り出すのを1本ずつにして、同時に動いても上限を超えない） */
async function claimNext(batchSize: number, hourlyLimit: number | null): Promise<{ limit: number; batch: ClaimedMail[] }> {
  if (!hourlyLimit) return { limit: batchSize, batch: await claimBatch(prisma, batchSize) };
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${QUEUE_LOCK_KEY}::bigint)`;
    // 送ったものに加えて、ほかの処理が今送っている途中のものも数える
    const [{ used }] = await tx.$queryRaw<{ used: number }[]>`
      SELECT COUNT(*)::int AS "used" FROM "mail_outbox"
      WHERE "sent_at" >= NOW() - INTERVAL '1 hour'
         OR ("status" = 'SENDING' AND "locked_at" >= NOW() - INTERVAL '10 minutes')`;
    const limit = Math.max(0, Math.min(batchSize, hourlyLimit - used));
    return { limit, batch: limit > 0 ? await claimBatch(tx, limit) : [] };
  });
}

/** 送り直しの上限に達したのに送信中のまま止まったメールを「送信できなかった」にする */
async function failStuckMails(now: Date): Promise<number> {
  const { count } = await prisma.mailOutbox.updateMany({
    where: { status: 'SENDING', attempts: { gte: MAIL_MAX_ATTEMPTS }, lockedAt: { lt: new Date(now.getTime() - STALE_LOCK_MINUTES * 60_000) } },
    data: { status: 'FAILED', lockedAt: null, lastError: '送信中に処理が止まりました（送り直しの上限に達しました）' },
  });
  return count;
}

/** 期限を過ぎたメール（上映が始まったあとのリマインドなど）を、送らずに消す */
async function dropExpiredMails(now: Date): Promise<number> {
  const { count } = await prisma.mailOutbox.deleteMany({ where: { status: { in: ['PENDING', 'FAILED'] }, expiresAt: { lte: now } } });
  return count;
}

export interface MailQueueResult {
  sent: number;
  retrying: number;
  failed: number;
  /** 期限を過ぎて送らずに消した件数 */
  expired: number;
}

/** 送信待ちのメールを少しずつ送る（時間の上限まで、またはなくなるまで繰り返す。時間の上限は1通ごとに確かめる） */
export async function processMailQueue(options: { timeBudgetMs?: number } = {}): Promise<MailQueueResult> {
  const { batchSize, concurrency, hourlyLimit } = mailQueueLimits();
  const deadline = Date.now() + (options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);
  const result: MailQueueResult = { sent: 0, retrying: 0, failed: 0, expired: 0 };
  if (Date.now() >= deadline) return result;

  const startedAt = new Date();
  result.failed += await failStuckMails(startedAt);
  result.expired += await dropExpiredMails(startedAt);

  while (Date.now() < deadline) {
    const { limit, batch } = await claimNext(batchSize, hourlyLimit);
    if (batch.length === 0) break;

    const outcomes = await mapWithConcurrency(batch, concurrency, async (mail) => {
      // 時間の上限を過ぎたら送らずに残す（関数の制限時間で途中で止まり、送ったのに記録できない、を防ぐ）
      if (Date.now() >= deadline) return { mail, skipped: true, error: null as string | null };
      try {
        await sendMail({ to: mail.toAddress, subject: mail.subject, text: mail.textBody, html: mail.htmlBody ?? undefined });
        return { mail, skipped: false, error: null as string | null };
      } catch (e) {
        return { mail, skipped: false, error: e instanceof Error ? e.message : String(e) };
      }
    });

    const now = new Date();
    const sentIds = outcomes.filter((o) => !o.skipped && o.error === null).map((o) => o.mail.id);
    if (sentIds.length > 0) {
      await prisma.mailOutbox.updateMany({ where: { id: { in: sentIds } }, data: { status: 'SENT', sentAt: now, lockedAt: null, lastError: null } });
      result.sent += sentIds.length;
    }
    const skippedIds = outcomes.filter((o) => o.skipped).map((o) => o.mail.id);
    if (skippedIds.length > 0) {
      // 送らなかったものは、取り出す前の状態に戻す（送り直しの回数にも数えない）
      await prisma.mailOutbox.updateMany({
        where: { id: { in: skippedIds } },
        data: { status: 'PENDING', lockedAt: null, nextAttemptAt: now, attempts: { decrement: 1 } },
      });
    }
    for (const { mail, skipped, error } of outcomes) {
      if (skipped || error === null) continue;
      const next = nextStateAfterFailure(mail.attempts, now);
      await prisma.mailOutbox.update({
        where: { id: mail.id },
        data: { status: next.status, nextAttemptAt: next.nextAttemptAt, lockedAt: null, lastError: error.slice(0, 500) },
      });
      if (next.status === 'FAILED') result.failed += 1;
      else result.retrying += 1;
      console.error('[mailQueue] メールを送れませんでした', { id: mail.id.toString(), attempts: mail.attempts, error });
    }
    // 時間切れか、取り出した件数が上限より少なければ（今送れるものはもうない）終える
    if (skippedIds.length > 0 || batch.length < limit) break;
  }
  return result;
}

/** 応答を返したあとに送信待ちを送る（画面の表示や操作を待たせない） */
export async function kickMailQueue(): Promise<void> {
  const run = () =>
    processMailQueue().catch((e) => {
      console.error('[mailQueue] 送信待ちの処理に失敗しました', e);
    });
  try {
    const { after } = await import('next/server');
    after(run);
  } catch {
    // リクエストの外（スクリプトなど）では、その場で送る
    await run();
  }
}

export interface MailQueueSummary {
  pending: number;
  failed: number;
}

/** 送信待ちと、送信できなかったメールの件数 */
export async function mailQueueSummary(): Promise<MailQueueSummary> {
  const groups = await prisma.mailOutbox.groupBy({ by: ['status'], where: { status: { in: ['PENDING', 'SENDING', 'FAILED'] } }, _count: { _all: true } });
  /** 状態ごとの件数 */
  const count = (status: string) => groups.find((g) => g.status === status)?._count._all ?? 0;
  return { pending: count('PENDING') + count('SENDING'), failed: count('FAILED') };
}

export interface MailProgress {
  total: number;
  sent: number;
  failed: number;
}

/** 元のお知らせなどごとの送信状況 */
export async function mailProgressByRef(category: MailCategory, refIds: readonly string[]): Promise<Map<string, MailProgress>> {
  const map = new Map<string, MailProgress>();
  if (refIds.length === 0) return map;
  const groups = await prisma.mailOutbox.groupBy({
    by: ['refId', 'status'],
    where: { category, refId: { in: [...refIds] } },
    _count: { _all: true },
  });
  for (const g of groups) {
    if (!g.refId) continue;
    const p = map.get(g.refId) ?? { total: 0, sent: 0, failed: 0 };
    p.total += g._count._all;
    if (g.status === 'SENT') p.sent += g._count._all;
    if (g.status === 'FAILED') p.failed += g._count._all;
    map.set(g.refId, p);
  }
  return map;
}

export interface UndeliveredMail {
  refId: string | null;
  label: string | null;
  /** 送信できなかった（FAILED）か、送り直しの途中か */
  failed: boolean;
  attempts: number;
}

/** まだ届いていないメール（送信できなかったもの、送り直しの途中のもの）。古い順に take 件 */
export async function undeliveredMails(category: MailCategory, take = 50): Promise<UndeliveredMail[]> {
  const rows = await prisma.mailOutbox.findMany({
    where: { category, OR: [{ status: 'FAILED' }, { status: { in: ['PENDING', 'SENDING'] }, lastError: { not: null } }] },
    orderBy: { id: 'asc' },
    take,
    select: { refId: true, label: true, status: true, attempts: true },
  });
  return rows.map((r) => ({ refId: r.refId, label: r.label, failed: r.status === 'FAILED', attempts: r.attempts }));
}

/** 送信できなかったメールを、もう一度送る対象に戻す。戻した件数を返す */
export async function retryFailedMails(): Promise<number> {
  const { count } = await prisma.mailOutbox.updateMany({
    where: { status: 'FAILED' },
    data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null },
  });
  return count;
}

/** 送ってから日数が経ったメールの記録を消す（本文に個人宛ての内容が残り続けないようにする） */
export async function sweepSentMails(olderThanDays = 30): Promise<number> {
  const { count } = await prisma.mailOutbox.deleteMany({
    where: { status: 'SENT', sentAt: { lt: new Date(Date.now() - olderThanDays * 86_400_000) } },
  });
  return count;
}
