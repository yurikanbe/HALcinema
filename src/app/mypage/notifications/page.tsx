import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadNotifications } from '@/lib/account/notifications';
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
  // 設定がまだなければ、すべて受け取る
  const [setting, inbox] = await Promise.all([
    prisma.notificationSetting.findUnique({
      where: { userId: session.user.id },
      select: { campaignNotify: true, seatMoveNotify: true },
    }),
    loadNotifications(session.user.id),
  ]);

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Notifications</div>
        <h1 className={shared.pageHeroTitle}>通知</h1>
        <p className={shared.pageHeroLead}>
          上映終了後のご案内や2本目割引、座席交換リクエスト、劇場からのお知らせが届きます。
        </p>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <Link href="/mypage" className={s.back}>
          ← マイページに戻る
        </Link>
        <NotificationInbox initial={{ ...inbox, now: Date.now() }} />
        <div className={s.settingsBlock}>
          <h2 className={s.settingsTitle}>通知の設定</h2>
          <p className={s.settingsLead}>通知はこのページに必ず届きます。メールでも受け取るかを選べます。</p>
          <NotificationToggles initial={{ campaignNotify: setting?.campaignNotify ?? true, seatMoveNotify: setting?.seatMoveNotify ?? true }} />
        </div>
      </section>
    </>
  );
}
