import type { Metadata } from 'next';
import './globals.css';
import Nav from '@/components/layout/Nav';
import Footer from '@/components/layout/Footer';
import AnnouncementBanner from '@/components/layout/AnnouncementBanner';
import RevealObserver from '@/components/layout/RevealObserver';
import SessionProviderWrapper from '@/components/layout/SessionProviderWrapper';
import PublicChrome from '@/components/layout/PublicChrome';

export const metadata: Metadata = {
  title: 'HAL CINEMA | Dive into Cinema',
  description: 'Starry / Abyss / Cyber — 3つのコンセプト空間。HAL CINEMAは名古屋が誇る立体没入型シアターです。',
};

/** サイト全体のレイアウト */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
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
