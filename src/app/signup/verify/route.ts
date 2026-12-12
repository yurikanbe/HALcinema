import { NextResponse } from 'next/server';
import { completeEmailVerification } from '@/lib/account/emailVerification';

/** 確認メールのリンクを開いたときに確認を完了し、ログイン画面へ移る */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await completeEmailVerification(url.searchParams.get('token') ?? '');
  return NextResponse.redirect(new URL(`/login?verified=${result}`, url.origin));
}
