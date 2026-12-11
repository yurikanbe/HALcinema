import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import NotificationInbox from '@/components/mypage/NotificationInbox';
import NotificationToggles from '@/components/mypage/NotificationToggles';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 通知',
};

/** 通知ページ */
export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect('/mypage');
  }

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Notifications</div>
        <h1 className={shared.pageHeroTitle}>通知</h1>
        <p className={shared.pageHeroLead}>
          上映終了後のご案内や、2本目割引のお知らせが届きます。
        </p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <Link href="/mypage" className={s.back}>
          ← マイページに戻る
        </Link>
        <NotificationInbox />
        <div className={s.settingsBlock}>
          <h2 className={s.settingsTitle}>通知の設定</h2>
          <p className={s.settingsLead}>受け取る通知の種類を選べます。</p>
          <NotificationToggles />
        </div>
      </section>
    </>
  );
}
