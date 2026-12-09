import { NextResponse } from 'next/server';
import { InvalidIdError } from '@/lib/api/bookingPayload';

/** BigInt を文字列にして JSON にできる形にする */
export function toJsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item)),
  ) as T;
}

/** 成功の JSON を返す */
export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(toJsonSafe(data), init);
}

/** エラーの JSON を返す */
export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

/** ルートハンドラーで不正な ID が見つかったら、500 ではなく 400 を返す */
export function withInvalidId<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof InvalidIdError) return jsonError(error.message, 400);
      throw error;
    }
  };
}
