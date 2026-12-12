'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { auth, signOut } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isStrongPassword } from '@/lib/admin/validation';
import { allowRequest, TOO_MANY_REQUESTS } from '@/lib/api/rateLimit';

export interface AccountFormState {
  error?: string;
  info?: string;
}

// 氏名の最大文字数（DB の列に合わせる）
const NAME_MAX = 100;

/** 氏名を変更する */
export async function updateNameAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await auth();
  if (!session?.user?.id) return { error: 'ログインし直してください。' };
  const name = String(formData.get('name') ?? '').trim();
  if (!name) return { error: '氏名を入力してください。' };
  if (name.length > NAME_MAX) return { error: `氏名は${NAME_MAX}文字以内で入力してください。` };

  await prisma.user.update({ where: { id: session.user.id }, data: { name } });
  revalidatePath('/mypage', 'layout');
  return { info: '氏名を変更しました。' };
}

/** パスワードを変更し、ほかの端末も含めてログインし直してもらう */
export async function changePasswordAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await auth();
  if (!session?.user?.id) return { error: 'ログインし直してください。' };
  const current = String(formData.get('current') ?? '');
  const next = String(formData.get('next') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  if (!current || !next || !confirm) return { error: 'すべての項目を入力してください。' };
  if (!isStrongPassword(next)) return { error: '新しいパスワードは英字と数字を含む8文字以上で入力してください。' };
  if (next !== confirm) return { error: '新しいパスワード（確認）が一致しません。' };
  // 今のパスワードの総当たりを防ぐ（10分に5回まで）
  if (!(await allowRequest(`change-password:${session.user.id}`, 5, 10 * 60 * 1000))) return { error: TOO_MANY_REQUESTS };

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { passwordHash: true } });
  if (!user?.passwordHash || !(await bcrypt.compare(current, user.passwordHash))) {
    return { error: '今のパスワードが正しくありません。' };
  }

  await prisma.user.update({ where: { id: session.user.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
  await signOut({ redirectTo: '/login?changed=1' });
  return {};
}
