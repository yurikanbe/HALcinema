import NowShowingBoardSkeleton from '@/components/movies/NowShowingBoardSkeleton';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 上映中・近日上映の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="上映情報を読み込んでいます">
      <PageHeroSk
        hint="Now Showing"
        title="上映中・近日上映"
        lead="API から取得した上映回と空席状況です。通常予約はこちらから、2本目限定価格は1本目鑑賞後の専用画面でのみ適用されます。"
      />
      <section className={`${shared.section} ${s.section}`}>
        <NowShowingBoardSkeleton />
      </section>
    </SkeletonRegion>
  );
}
