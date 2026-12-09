import { createHash } from 'node:crypto';

/** パスワードの指紋（ハッシュそのものは入れずに、変わったことだけ分かる短い値） */
export function passwordStamp(passwordHash: string | null | undefined): string {
  return createHash('sha256').update(passwordHash ?? '').digest('hex').slice(0, 16);
}
