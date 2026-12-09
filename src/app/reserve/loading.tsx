import ReserveFlowSkeleton from '@/components/reserve/ReserveFlowSkeleton';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** オンライン予約の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="予約画面を読み込んでいます">
      <PageHeroSk hint="Online Reservation" title="オンライン予約" />
      <section className={`${shared.section} ${s.section}`}>
        <ReserveFlowSkeleton />
      </section>
    </SkeletonRegion>
  );
}
