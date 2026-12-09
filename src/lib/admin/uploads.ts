import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** アップロード画像の保存先（既定は uploads/） */
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'));

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

/** アップロード画像を保存してパスを返す */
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
