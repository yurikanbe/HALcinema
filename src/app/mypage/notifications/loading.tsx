import { BackSk, NotificationInboxSkeleton, NotificationTogglesSkeleton } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 通知の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="通知を読み込んでいます">
      <PageHeroSk hint="Notifications" title="通知" lead="上映終了後のアンケート案内や、2本目割引の解放通知がここに届きます。" />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <NotificationInboxSkeleton />
        <div className={s.settingsBlock}>
          <h2 className={s.settingsTitle}>通知設定</h2>
          <NotificationTogglesSkeleton />
        </div>
      </section>
    </SkeletonRegion>
  );
}
