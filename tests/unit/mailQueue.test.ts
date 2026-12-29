import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = {
  id: bigint;
  toAddress: string;
  subject: string;
  textBody: string;
  htmlBody: string | null;
  category: string;
  refId: string | null;
  label: string | null;
  status: 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';
  attempts: number;
  nextAttemptAt: Date;
  lockedAt: Date | null;
  sentAt: Date | null;
  expiresAt: Date | null;
  lastError: string | null;
};

// メモリ上の送信待ち（SQL の取り出し・件数の数え方を同じ決まりでまねる）
const db = vi.hoisted(() => ({ rows: [] as Row[], created: [] as Record<string, unknown>[][], lock: Promise.resolve() as Promise<void>, useLock: true }));
const mail = vi.hoisted(() => ({ fail: new Set<string>(), sent: [] as string[], inFlight: 0, maxInFlight: 0, delayMs: 1 }));

vi.mock('@/lib/prisma', () => {
  const PRIORITY: Record<string, number> = { screening_cancel: 0, reminder: 1, waitlist: 1 };
  /** 少し待つ（同時に動く処理を割り込ませる） */
  const tick = () => new Promise((r) => setTimeout(r, 2));
  /** where の条件に合う行か（テストで使う形だけ） */
  const matches = (row: Row, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, cond]) => {
      if (key === 'OR') return (cond as Record<string, unknown>[]).some((w) => matches(row, w));
      const value = (row as Record<string, unknown>)[key];
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        const c = cond as Record<string, unknown>;
        if ('in' in c) return (c.in as unknown[]).includes(value);
        if ('not' in c) return value !== c.not;
        if ('gte' in c) return value !== null && (value as number | Date) >= (c.gte as number | Date);
        if ('lt' in c) return value !== null && (value as number | Date) < (c.lt as number | Date);
        if ('lte' in c) return value !== null && (value as number | Date) <= (c.lte as number | Date);
      }
      return value === cond;
    });
  /** data を行に書き込む（attempts の decrement にも対応） */
  const apply = (row: Row, data: Record<string, unknown>) => {
    for (const [key, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && 'decrement' in (v as object)) (row as Record<string, unknown>)[key] = (row as unknown as Record<string, number>)[key] - (v as { decrement: number }).decrement;
      else (row as Record<string, unknown>)[key] = v;
    }
  };
  /** SQL の取り出し（UPDATE ... RETURNING）と件数の確認をまねる */
  const queryRaw = async (sql: TemplateStringsArray, ...values: unknown[]) => {
    const text = sql.join('?');
    const now = Date.now();
    if (text.includes('COUNT(*)')) {
      const used = db.rows.filter(
        (r) => (r.sentAt && r.sentAt.getTime() >= now - 3_600_000) || (r.status === 'SENDING' && r.lockedAt && r.lockedAt.getTime() >= now - 600_000),
      ).length;
      // 数えてから取り出すまでの間に、ほかの処理が割り込めるようにする
      await tick();
      return [{ used }];
    }
    const limit = Number(values[values.length - 1]);
    const maxAttempts = Number(values[0]);
    const ready = db.rows
      .filter(
        (r) =>
          ((r.status === 'PENDING' && r.nextAttemptAt.getTime() <= now) ||
            (r.status === 'SENDING' && r.lockedAt !== null && r.lockedAt.getTime() < now - 600_000 && r.attempts < maxAttempts)) &&
          (r.expiresAt === null || r.expiresAt.getTime() > now),
      )
      .sort((a, b) => (PRIORITY[a.category] ?? 2) - (PRIORITY[b.category] ?? 2) || Number(a.id - b.id))
      .slice(0, limit);
    for (const r of ready) Object.assign(r, { status: 'SENDING', lockedAt: new Date(now), attempts: r.attempts + 1 });
    return ready.map((r) => ({ ...r }));
  };
  const mailOutbox = {
    createMany: async ({ data }: { data: Record<string, unknown>[] }) => db.created.push(data),
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const hit = db.rows.filter((r) => matches(r, where));
      hit.forEach((r) => apply(r, data));
      return { count: hit.length };
    },
    update: async ({ where, data }: { where: { id: bigint }; data: Record<string, unknown> }) => {
      const row = db.rows.find((r) => r.id === where.id);
      if (row) apply(row, data);
    },
    findMany: async ({ where, take }: { where: Record<string, unknown>; take: number }) => db.rows.filter((r) => matches(r, where)).slice(0, take),
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
      const before = db.rows.length;
      db.rows = db.rows.filter((r) => !matches(r, where));
      return { count: before - db.rows.length };
    },
  };
  return {
    prisma: {
      $queryRaw: queryRaw,
      mailOutbox,
      // トランザクションの中のロック（pg_advisory_xact_lock）は、トランザクションが終わるまで次を待たせる
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        let release = () => {};
        const tx = {
          $queryRaw: queryRaw,
          $executeRaw: async () => {
            if (!db.useLock) return 0;
            const previous = db.lock;
            db.lock = new Promise<void>((r) => (release = r));
            await previous;
            return 0;
          },
        };
        try {
          return await fn(tx);
        } finally {
          release();
        }
      },
    },
  };
});
vi.mock('@/lib/admin/mailer', () => ({
  sendMail: async ({ to }: { to: string }) => {
    mail.inFlight += 1;
    mail.maxInFlight = Math.max(mail.maxInFlight, mail.inFlight);
    await new Promise((r) => setTimeout(r, mail.delayMs));
    mail.inFlight -= 1;
    if (mail.fail.has(to)) throw new Error('SMTP down');
    mail.sent.push(to);
  },
}));

import {
  chunk,
  enqueueMails,
  MAIL_MAX_ATTEMPTS,
  MAIL_PRIORITY,
  mapWithConcurrency,
  nextStateAfterFailure,
  processMailQueue,
  retryDelayMs,
  undeliveredMails,
} from '@/lib/mail/queue';

let nextId = 1;

/** 送信待ちの行を作って積む */
function addRow(overrides: Partial<Row> = {}): Row {
  const id = BigInt(nextId++);
  const row: Row = {
    id,
    toAddress: `user${id}@example.com`,
    subject: '件名',
    textBody: '本文',
    htmlBody: null,
    category: 'announcement',
    refId: null,
    label: null,
    status: 'PENDING',
    attempts: 0,
    nextAttemptAt: new Date(Date.now() - 1000),
    lockedAt: null,
    sentAt: null,
    expiresAt: null,
    lastError: null,
    ...overrides,
  };
  db.rows.push(row);
  return row;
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
    Object.assign(db, { rows: [], lock: Promise.resolve(), useLock: true });
    Object.assign(mail, { fail: new Set(), sent: [], inFlight: 0, maxInFlight: 0, delayMs: 1 });
    process.env.MAIL_BATCH_SIZE = '3';
    process.env.MAIL_CONCURRENCY = '2';
    delete process.env.MAIL_HOURLY_LIMIT;
  });

  afterEach(() => {
    process.env = { ...env };
  });

  it('1回に取り出す件数と同時に送る数を絞り、なくなるまで繰り返す', async () => {
    for (let i = 0; i < 7; i++) addRow();
    expect(await processMailQueue()).toEqual({ sent: 7, retrying: 0, failed: 0, expired: 0 });
    expect(mail.maxInFlight).toBeLessThanOrEqual(2);
    expect(db.rows.every((r) => r.status === 'SENT')).toBe(true);
  });

  it('上映中止・リマインドのメールを、先に積んだお知らせより先に送る', async () => {
    process.env.MAIL_CONCURRENCY = '1';
    for (let i = 0; i < 4; i++) addRow({ category: 'announcement', toAddress: `news${i}@example.com` });
    addRow({ category: 'reminder', toAddress: 'remind@example.com' });
    addRow({ category: 'screening_cancel', toAddress: 'cancel@example.com' });
    await processMailQueue();
    expect(mail.sent.slice(0, 2)).toEqual(['cancel@example.com', 'remind@example.com']);
    expect(MAIL_PRIORITY.screening_cancel).toBeLessThan(MAIL_PRIORITY.announcement);
    expect(MAIL_PRIORITY.reminder).toBeLessThan(MAIL_PRIORITY.announcement);
  });

  it('送れたものは SENT にし、失敗したものは時間をおいて送り直す', async () => {
    addRow();
    const failing = addRow({ toAddress: 'down@example.com' });
    mail.fail.add('down@example.com');
    expect(await processMailQueue()).toEqual({ sent: 1, retrying: 1, failed: 0, expired: 0 });
    expect(failing).toMatchObject({ status: 'PENDING', attempts: 1, lastError: 'SMTP down', lockedAt: null });
    expect(failing.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('送り直しの上限に達したものは FAILED にする', async () => {
    const row = addRow({ toAddress: 'down@example.com', attempts: MAIL_MAX_ATTEMPTS - 1 });
    mail.fail.add('down@example.com');
    expect(await processMailQueue()).toEqual({ sent: 0, retrying: 0, failed: 1, expired: 0 });
    expect(row.status).toBe('FAILED');
  });

  it('送信中のまま止まったメールは取り直し、上限に達していたら取り直さずに FAILED にする', async () => {
    const old = new Date(Date.now() - 11 * 60_000);
    const retry = addRow({ status: 'SENDING', lockedAt: old, attempts: 2 });
    const stuck = addRow({ status: 'SENDING', lockedAt: old, attempts: MAIL_MAX_ATTEMPTS });
    const fresh = addRow({ status: 'SENDING', lockedAt: new Date(), attempts: MAIL_MAX_ATTEMPTS });
    const result = await processMailQueue();
    expect(retry.status).toBe('SENT');
    expect(stuck).toMatchObject({ status: 'FAILED', lockedAt: null });
    expect(fresh.status).toBe('SENDING');
    expect(result).toMatchObject({ sent: 1, failed: 1 });
    expect(mail.sent).not.toContain(stuck.toAddress);
  });

  it('上映が始まったあとのリマインド・空席のお知らせは、送らずに消す', async () => {
    addRow({ category: 'reminder', expiresAt: new Date(Date.now() - 1000), toAddress: 'late@example.com' });
    addRow({ category: 'waitlist', expiresAt: new Date(Date.now() + 3_600_000), toAddress: 'ok@example.com' });
    addRow({ category: 'reminder', status: 'FAILED', expiresAt: new Date(Date.now() - 1000) });
    expect(await processMailQueue()).toMatchObject({ sent: 1, expired: 2 });
    expect(mail.sent).toEqual(['ok@example.com']);
    expect(db.rows).toHaveLength(1);
  });

  it('1時間の上限があるときは、送ったものと送っている途中のものを数えて、残りの件数までしか送らない', async () => {
    process.env.MAIL_HOURLY_LIMIT = '5';
    addRow({ status: 'SENT', sentAt: new Date(Date.now() - 10 * 60_000) });
    addRow({ status: 'SENDING', lockedAt: new Date() });
    for (let i = 0; i < 10; i++) addRow();
    expect((await processMailQueue()).sent).toBe(3);
  });

  it('1時間の上限は、同時に動く送信処理どうしでも超えない', async () => {
    process.env.MAIL_HOURLY_LIMIT = '4';
    process.env.MAIL_BATCH_SIZE = '50';
    for (let i = 0; i < 20; i++) addRow();
    const results = await Promise.all([processMailQueue(), processMailQueue(), processMailQueue()]);
    expect(results.reduce((sum, r) => sum + r.sent, 0)).toBe(4);
    expect(mail.sent).toHaveLength(4);
  });

  it('（ロックがなければ）同時に動くと上限を超えてしまう', async () => {
    db.useLock = false;
    process.env.MAIL_HOURLY_LIMIT = '4';
    process.env.MAIL_BATCH_SIZE = '50';
    for (let i = 0; i < 20; i++) addRow();
    await Promise.all([processMailQueue(), processMailQueue(), processMailQueue()]);
    expect(mail.sent.length).toBeGreaterThan(4);
  });

  it('時間の上限を過ぎたら、取り出したメールも送らずに戻す（送り直しの回数にも数えない）', async () => {
    process.env.MAIL_BATCH_SIZE = '10';
    process.env.MAIL_CONCURRENCY = '1';
    mail.delayMs = 30;
    const rows = Array.from({ length: 5 }, () => addRow());
    const result = await processMailQueue({ timeBudgetMs: 45 });
    expect(result.sent).toBeGreaterThan(0);
    expect(result.sent).toBeLessThan(5);
    const left = rows.filter((r) => r.status !== 'SENT');
    expect(left.length).toBe(5 - result.sent);
    for (const r of left) expect(r).toMatchObject({ status: 'PENDING', attempts: 0, lockedAt: null });
  });

  it('残り時間がなければ何もしない', async () => {
    addRow();
    expect(await processMailQueue({ timeBudgetMs: -5 })).toEqual({ sent: 0, retrying: 0, failed: 0, expired: 0 });
    expect(mail.sent).toEqual([]);
  });
});

// まだ届いていないメール
describe('undeliveredMails', () => {
  beforeEach(() => {
    db.rows = [];
  });

  it('送信できなかったものと、送り直しの途中のものを、予約番号つきで返す', async () => {
    addRow({ category: 'screening_cancel', refId: '42', label: 'B-1', status: 'FAILED', attempts: 8 });
    addRow({ category: 'screening_cancel', refId: '42', label: 'B-2', status: 'PENDING', attempts: 2, lastError: 'SMTP down' });
    addRow({ category: 'screening_cancel', refId: '42', label: 'B-3', status: 'PENDING' });
    addRow({ category: 'screening_cancel', refId: '42', label: 'B-4', status: 'SENT' });
    addRow({ category: 'announcement', status: 'FAILED' });
    expect(await undeliveredMails('screening_cancel')).toEqual([
      { refId: '42', label: 'B-1', failed: true, attempts: 8 },
      { refId: '42', label: 'B-2', failed: false, attempts: 2 },
    ]);
  });
});
