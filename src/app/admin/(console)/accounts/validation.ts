/**
 * アカウント登録・編集の入力チェック（クライアントとサーバーで共通）
 *  E0001 必須 / E0002 文字数 / E0003 形式（メール・初期パスワード）
 * 重複・自分自身・最後の運営管理者（E0090・E0091・E0092）は、サーバー側（actions.ts）で確認する。
 */
import { msg } from '@/lib/admin/messages';
import { isEmail, isStrongPassword, type FieldErrors } from '@/lib/admin/validation';

export interface AccountInput {
  name: string;
  email: string;
  role: string;
  status: string;
  /** 初期パスワード（新規のみ） */
  password: string;
}

export const ROLE_OPTIONS = [
  { value: 'ADMIN', label: '運営管理者' },
  { value: 'STAFF', label: '運営スタッフ' },
] as const;

export const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: '有効' },
  { value: 'SUSPENDED', label: '停止' },
] as const;

export function validateAccount(input: AccountInput, isNew: boolean): FieldErrors {
  const e: FieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();

  if (!name) e.name = msg('E0001', '名前');
  else if (name.length > 50) e.name = msg('E0002', '名前', 50);

  if (!email) e.email = msg('E0001', 'メールアドレス');
  else if (email.length > 255) e.email = msg('E0002', 'メールアドレス', 255);
  else if (!isEmail(email)) e.email = msg('E0003', 'メールアドレス');

  if (!ROLE_OPTIONS.some((r) => r.value === input.role)) e.role = msg('E0001', '権限');
  if (!STATUS_OPTIONS.some((s) => s.value === input.status)) e.status = msg('E0001', '状態');

  if (isNew) {
    if (!input.password) e.password = msg('E0001', '初期パスワード');
    else if (!isStrongPassword(input.password)) e.password = msg('E0003', '初期パスワード');
  }
  return e;
}
