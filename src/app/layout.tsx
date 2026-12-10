import type { Metadata } from 'next';
import { Barlow_Condensed, Zen_Old_Mincho } from 'next/font/google';
import './globals.css';
import Nav from '@/components/layout/Nav';
import Footer from '@/components/layout/Footer';
import AnnouncementBanner from '@/components/layout/AnnouncementBanner';
import RevealObserver from '@/components/layout/RevealObserver';
import SessionProviderWrapper from '@/components/layout/SessionProviderWrapper';
import PublicChrome from '@/components/layout/PublicChrome';
import ScrollToTop from '@/components/layout/ScrollToTop';

// フォントはビルド時に取り込み、このサイトから配信する（Google への問い合わせで表示が止まらない）
const mincho = Zen_Old_Mincho({
  // 日本語フォントは重いので太さは2種類にする（600 は 700 で表示される）
  weight: ['400', '700'],
  display: 'swap',
  preload: false,
  variable: '--font-mincho',
});
const barlow = Barlow_Condensed({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-barlow',
});

export const metadata: Metadata = {
  title: 'HAL CINEMA | Dive into Cinema',
  description: 'Starry / Abyss / Cyber — 3つのコンセプト空間。HAL CINEMAは名古屋が誇る立体没入型シアターです。',
};

/** サイト全体のレイアウト */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={`${mincho.variable} ${barlow.variable}`}>
      <body>
        <ScrollToTop />
        <SessionProviderWrapper>
          {/* /admin（映画情報管理システム）では予約サイトのヘッダー・背景を出さない */}
          <PublicChrome nav={<Nav />} banner={<AnnouncementBanner />} reveal={<RevealObserver />} footer={<Footer />}>
            {children}
          </PublicChrome>
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
