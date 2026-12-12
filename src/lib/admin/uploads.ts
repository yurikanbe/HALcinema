import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** アップロード画像の保存先（既定は uploads/） */
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'));

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

/** ファイルの先頭のバイト列が、申告どおりの JPEG・PNG か */
function matchesImageSignature(data: Buffer, type: string): boolean {
  if (type === 'image/jpeg') return data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (type === 'image/png') return data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}

/** アップロード画像を保存してパスを返す */
export async function saveImage(file: File, folder: 'movies' | 'people' | 'screens'): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error('UNSUPPORTED_TYPE');
  const data = Buffer.from(await file.arrayBuffer());
  // 拡張子や申告された種類だけでなく、中身でも確かめる
  if (!matchesImageSignature(data, file.type)) throw new Error('UNSUPPORTED_TYPE');
  const name = `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}.${ext}`;
  const dir = path.join(UPLOAD_ROOT, folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), data);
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
