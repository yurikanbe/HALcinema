import { Prisma, PrismaClient } from '@prisma/client';

// 接続待ちの上限（秒）。Neon の休止からの復帰を待てる長さにする
const CONNECT_TIMEOUT_SEC = '10';
// 接続エラー時の再試行の回数
const MAX_RETRIES = 1;
// 再試行の対象にするエラー（DB に届かない・接続がタイムアウト）
const RETRY_CODES = new Set(['P1001', 'P1002']);
// 再試行してよい読み取りの操作（書き込みは二重実行を避けるため再試行しない）
const READ_ACTIONS = new Set<string>([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'queryRaw',
]);

/** 接続 URL に Neon 向けのタイムアウトを補う（pgbouncer=true は遅くなるので付けない） */
function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    // .env に指定がなければ値を足す
    const setDefault = (key: string, value: string) => {
      if (!url.searchParams.has(key)) url.searchParams.set(key, value);
    };
    setDefault('connect_timeout', CONNECT_TIMEOUT_SEC);
    setDefault('pool_timeout', CONNECT_TIMEOUT_SEC);
    return url.toString();
  } catch {
    return raw;
  }
}

/** DB に接続できなかったエラーかどうか */
function isConnectionError(e: unknown): boolean {
  return (
    (e instanceof Prisma.PrismaClientKnownRequestError && RETRY_CODES.has(e.code)) ||
    (e instanceof Prisma.PrismaClientInitializationError && (!e.errorCode || RETRY_CODES.has(e.errorCode)))
  );
}

/** Prisma クライアントを作る（トランザクション外の読み取りだけ、接続エラー時に再試行する） */
function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    datasourceUrl: databaseUrl(),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
  client.$use(async (params, next) => {
    const retryable = !params.runInTransaction && READ_ACTIONS.has(params.action);
    for (let attempt = 0; ; attempt++) {
      try {
        return await next(params);
      } catch (e) {
        if (!retryable || attempt >= MAX_RETRIES || !isConnectionError(e)) throw e;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  });
  return client;
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
