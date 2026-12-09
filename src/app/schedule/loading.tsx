import ScheduleTimelineSkeleton from '@/components/movies/ScheduleTimelineSkeleton';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 上映スケジュールの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="上映スケジュールを読み込んでいます">
      <PageHeroSk
        hint="Showtime"
        title="上映スケジュール"
        lead="日付を選択し、シアターで絞り込んで上映時間をご確認ください。回をクリックするとオンライン予約へ進めます。"
      />
      <section className={`${shared.section} ${s.sectionPt}`}>
        <ScheduleTimelineSkeleton />
      </section>
    </SkeletonRegion>
  );
}
