import { BackSk } from '@/components/mypage/MypageSkeletons';
import SeatMoveFlowSkeleton from '@/components/seat-move/SeatMoveFlowSkeleton';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 座席譲渡リクエストの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="座席譲渡リクエストを読み込んでいます">
      <PageHeroSk
        hint="Seat Transfer"
        title="座席譲渡リクエスト"
        lead={
          <>
            先約者として届いた譲渡リクエストに応答できます。承諾すると依頼者の仮予約に席が紐づきます。
            拒否または承諾時、依頼者の同じ上映回への他の承認待ちリクエストは<strong>連鎖キャンセル</strong>されます。送信は予約フロー（/reserve）から行います。
          </>
        }
      />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <SeatMoveFlowSkeleton />
      </section>
    </SkeletonRegion>
  );
}
