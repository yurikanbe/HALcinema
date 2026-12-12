import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import type { NewsCategory as DbNewsCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { formatJstIsoDate } from '@/lib/jstDate';
import type { NewsCategory, NewsItem } from '@/types';

// 公開のお知らせのキャッシュの目印（管理画面で保存したら捨てる）
export const NEWS_CACHE_TAG = 'public-news';

// DB の種類と画面の種類
export const NEWS_CATEGORY_BY_DB: Record<DbNewsCategory, NewsCategory> = {
  CAMPAIGN: 'campaign',
  EVENT: 'event',
  ANNOUNCEMENT: 'info',
};

// 一覧・バナーに出す要約の文字数
const EXCERPT_LENGTH = 60;

/** 本文の最初の段落から要約を作る */
export function newsExcerpt(body: string): string {
  const first = body.split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ').trim() ?? '';
  return first.length > EXCERPT_LENGTH ? `${first.slice(0, EXCERPT_LENGTH)}…` : first;
}

type NewsRecord = NewsItem & { publishedAt: string };

/** 公開日が決まっているお知らせを読む（5分間か、管理画面で保存するまでキャッシュ） */
const loadNewsRecords = unstable_cache(
  async (): Promise<NewsRecord[]> => {
    const rows = await prisma.news.findMany({
      where: { publishedAt: { not: null } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, title: true, body: true, category: true, isFeatured: true, publishedAt: true },
    });
    return rows.map((row) => ({
      id: row.id.toString(),
      title: row.title,
      category: NEWS_CATEGORY_BY_DB[row.category],
      date: formatJstIsoDate(row.publishedAt!),
      featured: row.isFeatured,
      excerpt: newsExcerpt(row.body ?? ''),
      body: row.body ?? '',
      publishedAt: row.publishedAt!.toISOString(),
    }));
  },
  ['public-news'],
  { tags: [NEWS_CACHE_TAG], revalidate: 300 },
);

/** 公開中のお知らせ（公開日時を過ぎたもの。新しい順） */
export const getPublicNews = cache(async (): Promise<NewsItem[]> => {
  const now = new Date().toISOString();
  return (await loadNewsRecords())
    .filter((item) => item.publishedAt <= now)
    .map(({ publishedAt, ...item }) => {
      void publishedAt;
      return item;
    });
});

/** バナーに出すお知らせ（公開中で、バナー表示にしたもの） */
export async function getFeaturedNews(): Promise<NewsItem | null> {
  return (await getPublicNews()).find((item) => item.featured) ?? null;
}
