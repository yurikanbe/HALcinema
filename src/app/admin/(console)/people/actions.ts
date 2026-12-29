'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import type { CreatorRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { MOVIES_CACHE_TAG } from '@/lib/movies/catalog';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { saveImage } from '@/lib/admin/uploads';
import { isAcceptedImage, PHOTO_MAX_BYTES, validatePerson, type FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR, type ActionResult } from '../movies/shared';

/** フォームの値を人物の入力値にする */
function readPersonForm(fd: FormData) {
  /** 項目の値を文字列で取り出す */
  const text = (key: string) => String(fd.get(key) ?? '');
  const file = fd.get('photo');
  return {
    photo: file instanceof File && file.size > 0 ? file : null,
    values: {
      name: text('name').trim(),
      kana: text('kana').trim(),
      isDirector: text('isDirector') === 'true',
      isActor: text('isActor') === 'true',
      profile: text('profile'),
    },
  };
}

/** 監督・俳優の選択を役割にする */
function toRole(isDirector: boolean, isActor: boolean): CreatorRole {
  return isDirector && isActor ? 'BOTH' : isDirector ? 'DIRECTOR' : 'ACTOR';
}

/** 入力チェック（クライアントと同じ validatePerson ＋ 写真・重複） */
async function checkPerson(fd: FormData, selfId?: bigint) {
  const { values, photo } = readPersonForm(fd);
  const errors: FieldErrors = validatePerson(values);
  if (photo && !isAcceptedImage(photo, PHOTO_MAX_BYTES)) errors.photo = msg('E0050');
  // 同じ名前＋ふりがなが登録済みなら E0051
  if (!errors.name && !errors.kana) {
    const same = await prisma.creator.findFirst({
      where: { name: values.name, nameKana: values.kana, ...(selfId ? { id: { not: selfId } } : {}) },
      select: { id: true },
    });
    if (same) errors.name = msg('E0051');
  }
  return { values, photo, errors };
}

/** 人物を登録する */
export async function createPerson(fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'people.manage' });
  const { values, photo, errors } = await checkPerson(fd);
  if (Object.keys(errors).length > 0) return { errors };

  try {
    const imageUrl = photo ? await saveImage(photo, 'people') : null;
    const created = await prisma.creator.create({
      select: { id: true },
      data: {
        name: values.name,
        nameKana: values.kana,
        role: toRole(values.isDirector, values.isActor),
        profile: values.profile.trim() || null,
        imageUrl,
      },
    });
    await recordAudit(actor, { action: 'PERSON_CREATE', targetType: 'person', targetId: created.id.toString(), summary: `${values.name}を登録` });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.people());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.people()}?msg=I0001`);
}

/** 人物を更新する */
export async function updatePerson(idText: string, fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'people.manage' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);
  const current = await prisma.creator.findUnique({ where: { id }, select: { imageUrl: true } });
  if (!current) return { errors: { [FORM_ERROR]: msg('E0006') } };

  const { values, photo, errors } = await checkPerson(fd, id);
  if (Object.keys(errors).length > 0) return { errors };

  try {
    const imageUrl = photo ? await saveImage(photo, 'people') : current.imageUrl;
    await prisma.creator.update({
      where: { id },
      data: {
        name: values.name,
        nameKana: values.kana,
        role: toRole(values.isDirector, values.isActor),
        profile: values.profile.trim() || null,
        imageUrl,
      },
    });
    await recordAudit(actor, { action: 'PERSON_UPDATE', targetType: 'person', targetId: idText, summary: `${values.name}の情報を更新` });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.people());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.people()}?msg=I0001`);
}

/** 削除確認に出す「ひも付く映画の本数」と「推し登録している会員数」 */
export async function getPersonDeleteInfo(idText: string): Promise<{ movieCount: number; fanCount: number }> {
  await requireAdminAction({ permission: 'people.manage' });
  if (!/^\d+$/.test(idText)) return { movieCount: 0, fanCount: 0 };
  const id = BigInt(idText);
  const [movies, fanCount] = await Promise.all([
    prisma.movieCreator.findMany({ where: { creatorId: id }, select: { movieId: true }, distinct: ['movieId'] }),
    prisma.userFavorite.count({ where: { creatorId: id } }),
  ]);
  return { movieCount: movies.length, fanCount };
}

/** 映画にひも付いていれば E0052（映画の本数）。できたら I0002 付きで人物一覧へ */
export async function deletePerson(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'people.manage' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  try {
    const { movieCount } = await getPersonDeleteInfo(idText);
    if (movieCount > 0) return { errors: { [FORM_ERROR]: msg('E0052', movieCount) } };
    // 推し登録（user_favorites）は一緒に消える
    const deleted = await prisma.creator.delete({ where: { id }, select: { name: true } });
    await recordAudit(actor, { action: 'PERSON_DELETE', targetType: 'person', targetId: idText, summary: `${deleted.name}を削除` });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.people());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.people()}?msg=I0002`);
}
