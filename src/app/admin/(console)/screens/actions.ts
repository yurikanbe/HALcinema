'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { saveImage } from '@/lib/admin/uploads';
import { isAcceptedImage, type FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import { MAX_PREVIEW_AREAS, validateScreen } from './validation';

const PREVIEW_MAX_BYTES = 5 * 1024 * 1024;

/**
 * 12 スクリーン編集の保存（運営管理者のみ）。
 * 状態と、視点プレビュー（エリア名＋画像、最大10件）を入れ替えて保存する。
 * フォームの項目：status、areaCount、行ごとに name_i・url_i（登録済みの画像）・file_i（新しい画像）
 */
export async function updateScreen(idText: string, fd: FormData): Promise<ActionResult> {
  await requireAdminAction({ adminOnly: true });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  const screen = await prisma.screen.findUnique({ where: { id }, include: { previewAreas: { select: { imageUrl: true } } } });
  if (!screen) return { errors: { [FORM_ERROR]: msg('E0006') } };

  const status = String(fd.get('status') ?? '');
  const count = Math.min(Number(fd.get('areaCount')) || 0, MAX_PREVIEW_AREAS + 5);
  const knownUrls = new Set(screen.previewAreas.map((a) => a.imageUrl));

  const rows = Array.from({ length: count }, (_, i) => {
    const file = fd.get(`file_${i}`);
    const url = String(fd.get(`url_${i}`) ?? '');
    return {
      name: String(fd.get(`name_${i}`) ?? '').trim(),
      file: file instanceof File && file.size > 0 ? file : null,
      // 登録済みの画像として受け付けるのは、このスクリーンに保存されているものだけ
      url: knownUrls.has(url) ? url : '',
    };
  });

  const errors: FieldErrors = validateScreen({
    status,
    areas: rows.map((r) => ({
      name: r.name,
      hasImage: !!r.file || !!r.url,
      imageInvalid: !!r.file && !isAcceptedImage(r.file, PREVIEW_MAX_BYTES),
    })),
  });
  if (Object.keys(errors).length > 0) return { errors };

  // 停止にするとき、今後の上映枠があれば停止できない
  if (status === 'SUSPENDED' && screen.status === 'ACTIVE') {
    const future = await prisma.screening.count({ where: { screenId: id, startTime: { gte: new Date() }, status: { not: 'CANCELLED' } } });
    if (future > 0) return { errors: { status: msg('E0042') } };
  }

  try {
    const saved = [];
    for (const [i, r] of rows.entries()) {
      saved.push({ screenId: id, name: r.name, imageUrl: r.file ? await saveImage(r.file, 'screens') : r.url, sortOrder: i });
    }
    // エリアは入れ替える（保存時に、削除された行を確定する）
    await prisma.$transaction([
      prisma.screen.update({ where: { id }, data: { status: status as 'ACTIVE' | 'SUSPENDED' } }),
      prisma.screenPreviewArea.deleteMany({ where: { screenId: id } }),
      prisma.screenPreviewArea.createMany({ data: saved }),
    ]);
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.screens());
  redirect(`${adminRoutes.screens()}?msg=I0001`);
}
