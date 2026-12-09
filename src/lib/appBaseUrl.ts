import { headers } from 'next/headers';

/** メール内リンクの基準 URL（Host ヘッダーは偽装できるため、使うのは開発時だけ） */
export async function appBaseUrl(): Promise<string | null> {
  const fixed = process.env.NEXTAUTH_URL ?? process.env.AUTH_URL;
  if (fixed) return fixed.replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production') return null;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${host}`;
}
