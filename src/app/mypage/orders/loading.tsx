import { BackSk, HistoryListSkeleton } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** フード注文履歴の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="フード注文履歴を読み込んでいます">
      <PageHeroSk hint="Food Orders" title="フード注文履歴" lead="館内フードのご注文と受け取り番号を確認できます。" />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <HistoryListSkeleton count={3} />
      </section>
    </SkeletonRegion>
  );
}
