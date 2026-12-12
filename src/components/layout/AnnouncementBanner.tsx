import { getFeaturedNews } from '@/lib/site/news';
import AnnouncementBannerClient from './AnnouncementBannerClient';

/** バナー表示にしたお知らせを読む（読めなければバナーを出さない） */
async function loadFeatured() {
  try {
    return await getFeaturedNews();
  } catch (error) {
    console.error('[news] バナーのお知らせを読めませんでした', error);
    return null;
  }
}

/** ページ上部のお知らせバナー */
export default async function AnnouncementBanner() {
  const featured = await loadFeatured();
  if (!featured) return null;
  return <AnnouncementBannerClient featured={{ id: featured.id, title: featured.title, category: featured.category }} />;
}
