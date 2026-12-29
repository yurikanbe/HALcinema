'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { Prisma } from '@prisma/client';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { countRecipients, deliverAnnouncement } from './delivery';
import {
  parseScheduledAt,
  validateAnnouncement,
  type AnnouncementInput,
  type AnnouncementTargetValue,
  type SubmitMode,
  TARGET_LABEL,
} from './validation';

const TARGETS: AnnouncementTargetValue[] = ['ALL_MEMBERS', 'CREATOR_FANS', 'MOVIE_BOOKERS'];
/** 数字の文字列を ID にする（不正なら null） */
const idOrNull = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v) ? BigInt(v) : null);

/** クライアントから届いた入力を、型の面で信用できる形にする */
function sanitize(input: AnnouncementInput): AnnouncementInput {
  /** 文字列以外を空文字にする */
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    title: str(input?.title),
    body: str(input?.body),
    relatedMovieId: str(input?.relatedMovieId),
    target: TARGETS.includes(input?.target) ? input.target : 'ALL_MEMBERS',
    targetCreatorId: str(input?.targetCreatorId),
    targetMovieId: str(input?.targetMovieId),
    sendInApp: input?.sendInApp === true,
    sendEmail: input?.sendEmail === true,
    timing: input?.timing === 'schedule' ? 'schedule' : 'now',
    scheduledAt: str(input?.scheduledAt),
  };
}

/** 配信人数の計算（フォームで配信対象を選んだときに自動表示する） */
export async function countRecipientsAction(target: AnnouncementTargetValue, creatorId: string, movieId: string): Promise<number> {
  await requireAdminAction({ permission: 'announcements.manage' });
  if (!TARGETS.includes(target)) return 0;
  return countRecipients({ target, creatorId: idOrNull(creatorId), movieId: idOrNull(movieId) });
}

export type SubmitResult = { errors: FieldErrors } | { id: string };

/** お知らせを下書き保存・配信・予約する（配信済みは保存しない） */
export async function submitAnnouncement(idText: string | null, rawInput: AnnouncementInput, mode: SubmitMode): Promise<SubmitResult> {
  const user = await requireAdminAction({ permission: 'announcements.manage' });
  const input = sanitize(rawInput);
  const now = new Date();

  let existingId: bigint | null = null;
  if (idText) {
    existingId = idOrNull(idText);
    const current = existingId ? await prisma.memberAnnouncement.findUnique({ where: { id: existingId } }) : null;
    if (!current) return { errors: { [FORM_ERROR]: msg('E0006') } };
    if (current.status === 'SENT' || (current.status === 'SCHEDULED' && current.scheduledAt && current.scheduledAt <= now)) {
      return { errors: { [FORM_ERROR]: '配信済み、または配信時刻を過ぎているため、変更できません。' } };
    }
  }

  const creatorId = input.target === 'CREATOR_FANS' ? idOrNull(input.targetCreatorId) : null;
  const movieId = input.target === 'MOVIE_BOOKERS' ? idOrNull(input.targetMovieId) : null;
  const count = mode === 'draft' ? null : await countRecipients({ target: input.target, creatorId, movieId });

  const errors = validateAnnouncement(input, mode, now, count);
  if (Object.keys(errors).length > 0) return { errors };

  // 関連映画・対象の人物・対象の映画は、存在するものだけを受け付ける
  const [related, creator, movie] = await Promise.all([
    idOrNull(input.relatedMovieId) ? prisma.movie.findUnique({ where: { id: idOrNull(input.relatedMovieId)! }, select: { id: true } }) : null,
    creatorId ? prisma.creator.findUnique({ where: { id: creatorId }, select: { id: true } }) : null,
    movieId ? prisma.movie.findUnique({ where: { id: movieId }, select: { id: true } }) : null,
  ]);

  const data = {
    title: input.title.trim(),
    body: input.body,
    relatedMovieId: related?.id ?? null,
    target: input.target,
    targetCreatorId: creator?.id ?? null,
    targetMovieId: movie?.id ?? null,
    sendInApp: input.sendInApp,
    sendEmail: input.sendEmail,
    status: mode === 'schedule' ? ('SCHEDULED' as const) : ('DRAFT' as const),
    scheduledAt: mode === 'schedule' ? parseScheduledAt(input.scheduledAt) : null,
  };

  let id: bigint;
  try {
    if (existingId) {
      await prisma.memberAnnouncement.update({ where: { id: existingId }, data });
      id = existingId;
    } else {
      id = (await prisma.memberAnnouncement.create({ data: { ...data, createdById: user.id }, select: { id: true } })).id;
    }
    if (mode === 'send') await deliverAnnouncement(id);
    if (mode !== 'draft') {
      await recordAudit(user, {
        action: mode === 'send' ? 'ANNOUNCEMENT_SEND' : 'ANNOUNCEMENT_SCHEDULE',
        targetType: 'announcement',
        targetId: id.toString(),
        summary: `「${data.title}」を${TARGET_LABEL[input.target]}（${count}人）に${mode === 'send' ? '配信' : `${input.scheduledAt.replace('T', ' ')} に配信予約`}`,
      });
    }
  } catch (e) {
    console.error('[submitAnnouncement]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.news());
  if (mode === 'draft') return { id: id.toString() };
  redirect(`${adminRoutes.news()}?msg=I0001`);
}

/** 削除（下書き・予約配信のみ）。できたら I0002 付きで一覧へ */
export async function deleteAnnouncement(idText: string): Promise<{ errors: FieldErrors }> {
  const actor = await requireAdminAction({ permission: 'announcements.manage' });
  const id = idOrNull(idText);
  if (!id) return { errors: { [FORM_ERROR]: msg('E0006') } };
  try {
    const deleted = await prisma.memberAnnouncement.delete({
      where: { id, OR: [{ status: 'DRAFT' }, { status: 'SCHEDULED', scheduledAt: { gt: new Date() } }] },
      select: { title: true, status: true },
    });
    await recordAudit(actor, {
      action: 'ANNOUNCEMENT_DELETE',
      targetType: 'announcement',
      targetId: idText,
      summary: `${deleted.status === 'DRAFT' ? '下書き' : '配信予約'}の「${deleted.title}」を削除`,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
      return { errors: { [FORM_ERROR]: '配信済み、または配信時刻を過ぎているため、削除できません。' } };
    }
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  revalidatePath(adminRoutes.news());
  redirect(`${adminRoutes.news()}?msg=I0002`);
}
