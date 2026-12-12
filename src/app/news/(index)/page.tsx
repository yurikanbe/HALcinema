import type { Metadata } from 'next';
import { getPublicNews } from '@/lib/site/news';
import shared from '@/styles/shared.module.css';
import NewsClient from '../NewsClient';

export const metadata: Metadata = {
  title: 'HAL CINEMA | お知らせ',
};

// 予約公開の時刻を過ぎたら出るように、5分ごとに作り直す
export const revalidate = 300;

/** お知らせページ */
export default async function NewsPage() {
  const news = await getPublicNews();
  const featured  = news.find(n => n.featured);
  const listItems = news.filter(n => !n.featured);

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>News &amp; Campaign</div>
        <h1 className={shared.pageHeroTitle}>お知らせ</h1>
        <p className={shared.pageHeroLead}>キャンペーン情報、イベント、施設に関するお知らせをお届けします。</p>
      </section>

      <NewsClient featured={featured} listItems={listItems} />
    </>
  );
}
