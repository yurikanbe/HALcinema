import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { jstDateString, jstTimeString } from '../../../schedules/time';
import SiteNewsForm from '../../SiteNewsForm';

export const metadata: Metadata = { title: 'サイトのお知らせ編集' };

/** 26 サイトのお知らせ作成・編集（編集） */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage({ permission: 'siteNews.manage' });
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const news = await prisma.news.findUnique({ where: { id: BigInt(id) } });
  if (!news) notFound();
  // 下書きのときは、公開するときの目安に今の時刻を入れておく
  const at = news.publishedAt ?? new Date();

  return (
    <>
      <PageHeader
        title="サイトのお知らせ編集"
        crumbs={[{ label: 'サイトのお知らせ', href: adminRoutes.siteNews() }, { label: '編集' }]}
      />
      <SiteNewsForm
        mode="edit"
        newsId={id}
        initial={{
          title: news.title,
          category: news.category,
          body: news.body ?? '',
          visibility: news.publishedAt ? 'publish' : 'draft',
          publishedAt: `${jstDateString(at)}T${jstTimeString(at)}`,
          featured: news.isFeatured,
        }}
      />
    </>
  );
}
