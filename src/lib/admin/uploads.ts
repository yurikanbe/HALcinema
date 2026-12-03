import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * 管理画面からアップロードした画像の保存先。
 * 既定はプロジェクト直下の uploads/（.gitignore 済み）。/uploads/... で配信する。
 * 本番で Vercel などファイルが残らない環境に置く場合は、ここをストレージサービスに差し替える。
 */
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'));

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

export async function saveImage(file: File, folder: 'movies' | 'people' | 'screens'): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error('UNSUPPORTED_TYPE');
  const name = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${ext}`;
  const dir = path.join(UPLOAD_ROOT, folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${folder}/${name}`;
}

/** /uploads/... のパスからファイルを読む（パス外へのアクセスは拒否） */
export async function readUpload(segments: string[]): Promise<{ data: Buffer; type: string } | null> {
  const target = path.resolve(UPLOAD_ROOT, ...segments);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return null;
  const ext = path.extname(target).slice(1).toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null;
  if (!type) return null;
  try {
    return { data: await readFile(target), type };
  } catch {
    return null;
  }
}
