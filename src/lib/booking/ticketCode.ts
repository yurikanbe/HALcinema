// サーバー専用（AUTH_SECRET か NEXTAUTH_SECRET で署名する）
import { createHmac, timingSafeEqual } from 'node:crypto';

// 入場用 QR に入れる文字列: HALCINEMA:<予約番号>:<署名>
const PREFIX = 'HALCINEMA';
const SIGNATURE_LENGTH = 12;

/** 署名用の鍵（本番で未設定ならエラー。開発中だけ固定値） */
function secret(): string {
  const value = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET または NEXTAUTH_SECRET が設定されていません');
  }
  return 'dev-ticket-secret';
}

/** 予約番号の署名を作る */
function sign(bookingNumber: string): string {
  return createHmac('sha256', secret()).update(`ticket:${bookingNumber}`).digest('base64url').slice(0, SIGNATURE_LENGTH);
}

/** 予約番号から入場用 QR の文字列を作る */
export function buildTicketCode(bookingNumber: string): string {
  return `${PREFIX}:${bookingNumber}:${sign(bookingNumber)}`;
}

/** 入場用 QR の文字列を確かめ、正しければ予約番号を返す */
export function verifyTicketCode(code: string): string | null {
  const [prefix, bookingNumber, signature, ...rest] = code.trim().split(':');
  if (prefix !== PREFIX || !bookingNumber || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(bookingNumber));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return bookingNumber;
}
