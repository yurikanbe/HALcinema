import type { FieldErrors } from '@/lib/admin/validation';

/** 画面全体に出すエラー（項目に紐づかないもの）の errors のキー */
export const FORM_ERROR = '_form';

/** 入力エラーがあるときのサーバーアクションの戻り値。成功したときは redirect するので戻らない */
export interface ActionResult {
  errors: FieldErrors;
}
