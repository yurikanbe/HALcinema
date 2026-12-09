import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertSignupPayload, createMemberId } from '@/lib/api/authPayload';
import { jsonError, jsonOk } from '@/lib/api/response';
import { allowRequest, clientIp, TOO_MANY_REQUESTS } from '@/lib/api/rateLimit';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { startEmailVerification } from '@/lib/emailVerification';

/** 会員登録する */
export async function POST(request: Request) {
  // 大量登録を防ぐ（1時間に10件まで）
  if (!allowRequest(`signup:${await clientIp(request.headers)}`, 10, 60 * 60 * 1000)) {
    return jsonError(TOO_MANY_REQUESTS, 429);
  }
  let payload;

  try {
    payload = assertSignupPayload(await request.json());
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : 'リクエストの形式が正しくありません', 400);
  }

  try {
    const passwordHash = await bcrypt.hash(payload.password, 10);

    await prisma.user.create({
      data: {
        memberId: createMemberId(),
        email: payload.email,
        passwordHash,
        name: payload.name,
        role: 'MEMBER',
      },
    });

  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return jsonError('このメールアドレスはすでに登録されています', 409);
    }
    return jsonError(error instanceof Error ? error.message : '会員登録に失敗しました', 400);
  }

  // 確認メールを送る。送れなかったときもログイン画面から再送できる
  let verify = false;
  try {
    verify = await startEmailVerification(payload.email, payload.name, await appBaseUrl());
  } catch (error) {
    verify = true;
    console.error('[signup] 確認メールの送信に失敗しました', error);
  }
  return jsonOk({ ok: true, verify }, { status: 201 });
}
