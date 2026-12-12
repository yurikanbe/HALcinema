import { BackSk, HistoryListSkeleton } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from '../page.module.css';

/** 予約履歴の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="予約履歴を読み込んでいます">
      <PageHeroSk hint="Booking History" title="予約履歴" lead="ご利用いただいた予約の履歴です。電子チケットの再表示もこちらから。" />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <HistoryListSkeleton />
      </section>
    </SkeletonRegion>
  );
}
