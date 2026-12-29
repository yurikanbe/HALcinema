import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';

/**
 * 一斉に送るメールの送信待ち（mail_outbox）。
 * 宛先ごとに1件ずつ積み、1回に送る件数と同時に送る数を絞って少しずつ送る。
 * 失敗したら時間をおいて送り直すので、積んだメールは全員に届くまで送り続ける。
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
}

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

/** 送る順番が来たメールを limit 件取り出して「送信中」にする（同時に動いても同じメールは取り出さない。送信中のまま10分止まったものも取り出す） */
async function claimBatch(limit: number): Promise<ClaimedMail[]> {
  return prisma.$queryRaw<ClaimedMail[]>`
    UPDATE "mail_outbox"
    SET "status" = 'SENDING', "locked_at" = NOW(), "attempts" = "attempts" + 1
    WHERE "id" IN (
      SELECT "id" FROM "mail_outbox"
      WHERE ("status" = 'PENDING' AND "next_attempt_at" <= NOW())
         OR ("status" = 'SENDING' AND "locked_at" < NOW() - INTERVAL '10 minutes')
      ORDER BY "id"
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "to_address" AS "toAddress", "subject", "text_body" AS "textBody", "html_body" AS "htmlBody", "attempts"`;
}

/** 直近1時間に送った件数から、今回送ってよい件数を決める */
async function allowedThisRun(batchSize: number, hourlyLimit: number | null, now: Date): Promise<number> {
  if (!hourlyLimit) return batchSize;
  const sentLastHour = await prisma.mailOutbox.count({ where: { sentAt: { gte: new Date(now.getTime() - 3_600_000) } } });
  return Math.max(0, Math.min(batchSize, hourlyLimit - sentLastHour));
}

export interface MailQueueResult {
  sent: number;
  retrying: number;
  failed: number;
}

/** 送信待ちのメールを少しずつ送る（時間の上限まで、またはなくなるまで繰り返す） */
export async function processMailQueue(options: { timeBudgetMs?: number } = {}): Promise<MailQueueResult> {
  const { batchSize, concurrency, hourlyLimit } = mailQueueLimits();
  const deadline = Date.now() + (options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);
  const result: MailQueueResult = { sent: 0, retrying: 0, failed: 0 };

  while (Date.now() < deadline) {
    const limit = await allowedThisRun(batchSize, hourlyLimit, new Date());
    if (limit === 0) break;
    const batch = await claimBatch(limit);
    if (batch.length === 0) break;

    const outcomes = await mapWithConcurrency(batch, concurrency, async (mail) => {
      try {
        await sendMail({ to: mail.toAddress, subject: mail.subject, text: mail.textBody, html: mail.htmlBody ?? undefined });
        return { mail, error: null as string | null };
      } catch (e) {
        return { mail, error: e instanceof Error ? e.message : String(e) };
      }
    });

    const now = new Date();
    const sentIds = outcomes.filter((o) => o.error === null).map((o) => o.mail.id);
    if (sentIds.length > 0) {
      await prisma.mailOutbox.updateMany({ where: { id: { in: sentIds } }, data: { status: 'SENT', sentAt: now, lockedAt: null, lastError: null } });
      result.sent += sentIds.length;
    }
    for (const { mail, error } of outcomes) {
      if (error === null) continue;
      const next = nextStateAfterFailure(mail.attempts, now);
      await prisma.mailOutbox.update({
        where: { id: mail.id },
        data: { status: next.status, nextAttemptAt: next.nextAttemptAt, lockedAt: null, lastError: error.slice(0, 500) },
      });
      if (next.status === 'FAILED') result.failed += 1;
      else result.retrying += 1;
      console.error('[mailQueue] メールを送れませんでした', { id: mail.id.toString(), attempts: mail.attempts, error });
    }
    // 取り出した件数が上限より少なければ、今送れるものはもうない
    if (batch.length < limit) break;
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
