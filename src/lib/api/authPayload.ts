import { isStrongPassword } from '@/lib/admin/validation';

export interface SignupPayload {
  name?: string;
  email?: string;
  password?: string;
}

/** 会員登録の入力を確かめる */
export function assertSignupPayload(value: unknown): Required<SignupPayload> {
  if (!value || typeof value !== 'object') {
    throw new Error('リクエストの形式が正しくありません');
  }

  const payload = value as SignupPayload;
  const name = payload.name?.trim();
  const email = payload.email?.trim().toLowerCase();
  const password = payload.password;

  if (!name) throw new Error('お名前を入力してください');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('正しいメールアドレスを入力してください');
  }
  if (!password || !isStrongPassword(password)) {
    throw new Error('パスワードは英字と数字を含む8文字以上で入力してください');
  }

  return { name, email, password };
}

/** 会員番号を作る */
export function createMemberId(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = crypto.randomUUID().replaceAll('-', '').slice(0, 4).toUpperCase();
  return `M${timestamp}${random}`.slice(0, 20);
}
