import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DevLabPanel from '@/components/dev/DevLabPanel';
import { canUseDevTools } from '@/lib/dev/demoUsers';
import shared from '@/styles/shared.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | Dev Lab',
  robots: { index: false, follow: false },
};

/** 開発用ページ */
export default async function DevLabPage() {
  if (!(await canUseDevTools())) {
    notFound();
  }

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Development</div>
        <h1 className={shared.pageHeroTitle}>開発ラボ</h1>
        <p className={shared.pageHeroLead}>
          複数アカウントの切り替えと、座席交換機能の動作確認用ページです。`npm run dev` 実行時に、デモアカウントでログインしているときだけ利用できます。
        </p>
      </section>

      <section className={shared.section}>
        <DevLabPanel />
      </section>
    </>
  );
}
