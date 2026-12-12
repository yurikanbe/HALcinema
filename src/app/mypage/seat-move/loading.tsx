import { BackSk } from '@/components/mypage/MypageSkeletons';
import SeatMoveFlowSkeleton from '@/components/seat-move/SeatMoveFlowSkeleton';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 座席交換リクエストの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="座席交換リクエストを読み込んでいます">
      <PageHeroSk
        hint="Seat Transfer"
        title="座席交換リクエスト"
        lead="あなたの席に届いた交換のお願いを確認できます。上映開始30分前まで応答できます。"
      />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <SeatMoveFlowSkeleton />
      </section>
    </SkeletonRegion>
  );
}
