/** ロール登録・編集の入力チェック（名前の重複はサーバー側で確認） */
import { msg } from '@/lib/admin/messages';
import { isPermission } from '@/lib/admin/permissions';
import type { FieldErrors } from '@/lib/admin/validation';

export const ROLE_NAME_MAX = 50;
export const ROLE_DESCRIPTION_MAX = 200;

export interface RoleInput {
  name: string;
  description: string;
  permissions: string[];
}

/** 入力値を文字列・文字列の配列にそろえる */
export function sanitizeRole(input: unknown): RoleInput {
  const raw = (input ?? {}) as Record<string, unknown>;
  /** 文字列以外を空文字にする */
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const permissions = Array.isArray(raw.permissions) ? raw.permissions.filter((p): p is string => typeof p === 'string') : [];
  return { name: str(raw.name).trim(), description: str(raw.description).trim(), permissions };
}

/** ロールの入力チェック */
export function validateRole(input: RoleInput): FieldErrors {
  const e: FieldErrors = {};
  if (!input.name) e.name = msg('E0001', 'ロール名');
  else if (input.name.length > ROLE_NAME_MAX) e.name = msg('E0002', 'ロール名', ROLE_NAME_MAX);
  if (input.description.length > ROLE_DESCRIPTION_MAX) e.description = msg('E0002', '説明', ROLE_DESCRIPTION_MAX);
  if (input.permissions.length === 0) e.permissions = msg('E0112');
  else if (!input.permissions.every(isPermission)) e.permissions = msg('E0003', '権限');
  return e;
}
