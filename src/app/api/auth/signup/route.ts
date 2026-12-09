import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertSignupPayload, createMemberId } from '@/lib/api/authPayload';
import { jsonError, jsonOk } from '@/lib/api/response';

/** 会員登録する */
export async function POST(request: Request) {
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

    return jsonOk({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return jsonError('このメールアドレスはすでに登録されています', 409);
    }
    return jsonError(error instanceof Error ? error.message : '会員登録に失敗しました', 400);
  }
}
