import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Neon（サーバーレス PostgreSQL）向けに接続 URL を補う。
 * - connect_timeout: Neon は一定時間アクセスがないと休止し、復帰に数秒かかる。
 *   Prisma の既定 5 秒だと復帰中に P1001（Can't reach database server）になるため延ばす。
 * - pool_timeout: 接続プールの空き待ちで失敗しないよう延ばす。
 * .env に同じ指定があればそちらを優先する。
 * ※ pgbouncer=true は付けない（Neon のプーラーはプリペアドステートメントに対応しており、
 *   付けると1クエリごとの往復が増えて約5倍遅くなる）。
 */
function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    const set = (key: string, value: string) => {
      if (!url.searchParams.has(key)) url.searchParams.set(key, value);
    };
    set('connect_timeout', '30');
    set('pool_timeout', '30');
    return url.toString();
  } catch {
    return raw;
  }
}

/** 接続できなかった（休止からの復帰中など）ときだけ、少し待って再試行する */
const RETRY_CODES = new Set(['P1001', 'P1002']);
const MAX_RETRIES = 2;

function isConnectionError(e: unknown): boolean {
  return (
    (e instanceof Prisma.PrismaClientKnownRequestError && RETRY_CODES.has(e.code)) ||
    (e instanceof Prisma.PrismaClientInitializationError && (!e.errorCode || RETRY_CODES.has(e.errorCode)))
  );
}

function createPrismaClient(): PrismaClient {
  const client = new PrismaClient({
    datasourceUrl: databaseUrl(),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
  client.$use(async (params, next) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await next(params);
      } catch (e) {
        if (attempt >= MAX_RETRIES || !isConnectionError(e)) throw e;
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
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
