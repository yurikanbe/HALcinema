'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { NEWS_CACHE_TAG } from '@/lib/site/news';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import { parseScheduledAt } from '../news/validation';
import { validateSiteNews, type SiteNewsCategoryValue, type SiteNewsInput } from './validation';

/** フォームの値を入力値にする */
function readForm(fd: FormData): SiteNewsInput {
  /** 項目の値を文字列で取り出す */
  const text = (key: string) => String(fd.get(key) ?? '');
  return {
    title: text('title'),
    category: text('category'),
    body: text('body'),
    visibility: text('visibility'),
    publishedAt: text('publishedAt'),
    featured: text('featured') === 'true',
  };
}

/** 保存する値にする（下書きは公開日時を持たない） */
function toData(values: SiteNewsInput) {
  return {
    title: values.title.trim(),
    category: values.category as SiteNewsCategoryValue,
    body: values.body.replace(/\r\n/g, '\n').trim(),
    publishedAt: values.visibility === 'publish' ? parseScheduledAt(values.publishedAt) : null,
    isFeatured: values.featured,
  };
}

/** 保存後に、一覧と公開ページを作り直す */
function refresh() {
  revalidatePath(adminRoutes.siteNews());
  revalidateTag(NEWS_CACHE_TAG);
}

/** 公開のお知らせを登録する */
export async function createSiteNews(fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'siteNews.manage' });
  const values = readForm(fd);
  const errors = validateSiteNews(values);
  if (Object.keys(errors).length > 0) return { errors };

  try {
    const data = toData(values);
    // バナーに出すのは1件だけなので、先に他を外してから登録する
    const created = await prisma.$transaction(async (tx) => {
      if (data.isFeatured) await tx.news.updateMany({ where: { isFeatured: true }, data: { isFeatured: false } });
      return tx.news.create({ data, select: { id: true } });
    });
    await recordAudit(actor, {
      action: 'SITE_NEWS_CREATE',
      targetType: 'siteNews',
      targetId: created.id.toString(),
      summary: `「${data.title}」を${data.publishedAt ? '公開' : '下書き'}で登録`,
    });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  refresh();
  redirect(`${adminRoutes.siteNews()}?msg=I0001`);
}

/** 公開のお知らせを更新する */
export async function updateSiteNews(idText: string, fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'siteNews.manage' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);
  const values = readForm(fd);
  const errors = validateSiteNews(values);
  if (Object.keys(errors).length > 0) return { errors };

  try {
    const data = toData(values);
    await prisma.$transaction([
      ...(data.isFeatured
        ? [prisma.news.updateMany({ where: { isFeatured: true, id: { not: id } }, data: { isFeatured: false } })]
        : []),
      prisma.news.update({ where: { id }, data }),
    ]);
    await recordAudit(actor, {
      action: 'SITE_NEWS_UPDATE',
      targetType: 'siteNews',
      targetId: idText,
      summary: `「${data.title}」を${data.publishedAt ? '公開' : '下書き'}で更新`,
    });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  refresh();
  redirect(`${adminRoutes.siteNews()}?msg=I0001`);
}

/** 公開のお知らせを削除する */
export async function deleteSiteNews(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'siteNews.manage' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };

  try {
    const deleted = await prisma.news.delete({ where: { id: BigInt(idText) }, select: { title: true } });
    await recordAudit(actor, { action: 'SITE_NEWS_DELETE', targetType: 'siteNews', targetId: idText, summary: `「${deleted.title}」を削除` });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  refresh();
  redirect(`${adminRoutes.siteNews()}?msg=I0002`);
}
