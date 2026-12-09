import { TicketCardSkeleton } from '@/components/mypage/MypageSkeletons';
import { Bone, SkeletonRegion } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 電子チケットの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="電子チケットを読み込んでいます">
      <section className={`${shared.section} ${s.section}`}>
        <div className={s.back}>
          <Bone w={132} h={12} />
        </div>
        <div className={s.heading}>
          <div className={shared.sectionHint}>E-Ticket</div>
          <h1 className={s.headingTitle}>電子チケット</h1>
        </div>
        <TicketCardSkeleton />
      </section>
    </SkeletonRegion>
  );
}
