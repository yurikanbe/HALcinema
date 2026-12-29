import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { id: bigint; toAddress: string; subject: string; textBody: string; htmlBody: string | null; attempts: number };

const db = vi.hoisted(() => ({
  batches: [] as Row[][],
  claimLimits: [] as number[],
  sentLastHour: 0,
  created: [] as Record<string, unknown>[][],
  updateMany: [] as { where: unknown; data: Record<string, unknown> }[],
  updates: [] as { where: { id: bigint }; data: Record<string, unknown> }[],
}));
const mail = vi.hoisted(() => ({ fail: new Set<string>(), sent: [] as string[], inFlight: 0, maxInFlight: 0 }));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: async (_sql: TemplateStringsArray, ...values: unknown[]) => {
      db.claimLimits.push(Number(values[values.length - 1]));
      return db.batches.shift() ?? [];
    },
    mailOutbox: {
      createMany: async ({ data }: { data: Record<string, unknown>[] }) => db.created.push(data),
      // 直近1時間に送った件数（このテストで送ったぶんも数える）
      count: async () => db.sentLastHour + mail.sent.length,
      updateMany: async (args: { where: unknown; data: Record<string, unknown> }) => {
        db.updateMany.push(args);
        return { count: 0 };
      },
      update: async (args: { where: { id: bigint }; data: Record<string, unknown> }) => db.updates.push(args),
    },
  },
}));
vi.mock('@/lib/admin/mailer', () => ({
  sendMail: async ({ to }: { to: string }) => {
    mail.inFlight += 1;
    mail.maxInFlight = Math.max(mail.maxInFlight, mail.inFlight);
    await new Promise((r) => setTimeout(r, 1));
    mail.inFlight -= 1;
    if (mail.fail.has(to)) throw new Error('SMTP down');
    mail.sent.push(to);
  },
}));

import {
  chunk,
  enqueueMails,
  MAIL_MAX_ATTEMPTS,
  mapWithConcurrency,
  nextStateAfterFailure,
  processMailQueue,
  retryDelayMs,
} from '@/lib/mail/queue';

/** 送信待ちの行を作る */
function row(id: number, attempts = 1): Row {
  return { id: BigInt(id), toAddress: `user${id}@example.com`, subject: '件名', textBody: '本文', htmlBody: null, attempts };
}

// 送り直しの間隔
describe('retryDelayMs と nextStateAfterFailure', () => {
  it('失敗するたびに待ち時間を延ばす', () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(5 * 60_000);
    expect(retryDelayMs(99)).toBe(720 * 60_000);
  });

  it('上限までは時間をおいて送り直し、上限に達したら FAILED にする', () => {
    const now = new Date('2026-12-29T00:00:00Z');
    expect(nextStateAfterFailure(1, now)).toEqual({ status: 'PENDING', nextAttemptAt: new Date(now.getTime() + 60_000) });
    expect(nextStateAfterFailure(MAIL_MAX_ATTEMPTS, now).status).toBe('FAILED');
  });

  it('送り直しの待ち時間の合計は、1日の送信上限が戻るまで（20時間以上）続く', () => {
    let total = 0;
    for (let n = 1; n < MAIL_MAX_ATTEMPTS; n++) total += retryDelayMs(n);
    expect(total).toBeGreaterThanOrEqual(20 * 3_600_000);
  });
});

// 補助の関数
describe('chunk と mapWithConcurrency', () => {
  it('指定の件数ずつに分ける', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });

  it('同時に動かす数を上限までに抑え、結果は元の順に返す', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([5, 1, 4, 2, 3], 2, async (n) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, n));
      running -= 1;
      return n * 10;
    });
    expect(result).toEqual([50, 10, 40, 20, 30]);
    expect(peak).toBe(2);
  });
});

// 送信待ちに積む
describe('enqueueMails', () => {
  beforeEach(() => {
    db.created = [];
  });

  it('宛先のないものは積まず、1000件ずつに分けて入れる', async () => {
    const mails = Array.from({ length: 2001 }, (_, i) => ({ to: ` user${i}@example.com `, subject: 's', text: 't', category: 'announcement' as const, refId: '7' }));
    mails.push({ to: '  ', subject: 's', text: 't', category: 'announcement', refId: '7' });
    expect(await enqueueMails(mails)).toBe(2001);
    expect(db.created.map((part) => part.length)).toEqual([1000, 1000, 1]);
    expect(db.created[0][0]).toMatchObject({ toAddress: 'user0@example.com', category: 'announcement', refId: '7' });
  });
});

// 送信待ちを少しずつ送る
describe('processMailQueue', () => {
  const env = { ...process.env };

  beforeEach(() => {
    Object.assign(db, { batches: [], claimLimits: [], sentLastHour: 0, updateMany: [], updates: [] });
    Object.assign(mail, { fail: new Set(), sent: [], inFlight: 0, maxInFlight: 0 });
    process.env.MAIL_BATCH_SIZE = '3';
    process.env.MAIL_CONCURRENCY = '2';
    delete process.env.MAIL_HOURLY_LIMIT;
  });

  afterEach(() => {
    process.env = { ...env };
  });

  it('1回に取り出す件数と同時に送る数を絞り、なくなるまで繰り返す', async () => {
    db.batches = [[row(1), row(2), row(3)], [row(4), row(5), row(6)], [row(7)]];
    const result = await processMailQueue();
    expect(result).toEqual({ sent: 7, retrying: 0, failed: 0 });
    expect(db.claimLimits).toEqual([3, 3, 3]);
    expect(mail.maxInFlight).toBeLessThanOrEqual(2);
    expect(mail.sent).toHaveLength(7);
  });

  it('送れたものは SENT にし、失敗したものは時間をおいて送り直す', async () => {
    mail.fail.add('user2@example.com');
    db.batches = [[row(1), row(2, 1)]];
    const result = await processMailQueue();
    expect(result).toEqual({ sent: 1, retrying: 1, failed: 0 });
    expect(db.updateMany[0].data).toMatchObject({ status: 'SENT' });
    expect(db.updates[0]).toMatchObject({ where: { id: BigInt(2) }, data: { status: 'PENDING', lastError: 'SMTP down' } });
  });

  it('送り直しの上限に達したものは FAILED にする', async () => {
    mail.fail.add('user9@example.com');
    db.batches = [[row(9, MAIL_MAX_ATTEMPTS)]];
    expect(await processMailQueue()).toEqual({ sent: 0, retrying: 0, failed: 1 });
    expect(db.updates[0].data.status).toBe('FAILED');
  });

  it('1時間の上限があるときは、残りの件数までしか取り出さない', async () => {
    process.env.MAIL_HOURLY_LIMIT = '10';
    db.sentLastHour = 9;
    db.batches = [[row(1)]];
    await processMailQueue();
    expect(db.claimLimits).toEqual([1]);
  });

  it('1時間の上限に達していたら何も送らない', async () => {
    process.env.MAIL_HOURLY_LIMIT = '10';
    db.sentLastHour = 10;
    db.batches = [[row(1)]];
    expect(await processMailQueue()).toEqual({ sent: 0, retrying: 0, failed: 0 });
    expect(db.claimLimits).toEqual([]);
  });

  it('時間の上限を過ぎたら、残りは次の実行に回す', async () => {
    db.batches = [[row(1), row(2), row(3)], [row(4)]];
    const result = await processMailQueue({ timeBudgetMs: 0 });
    expect(result.sent).toBe(0);
    expect(db.batches).toHaveLength(2);
  });
});
