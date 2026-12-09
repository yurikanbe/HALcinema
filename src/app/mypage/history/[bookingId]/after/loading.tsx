import AfterMovieSkeleton from '@/components/after-movie/AfterMovieSkeleton';
import { BackSk } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 鑑賞後（2本目のおすすめ）の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="おすすめの上映を読み込んでいます">
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <AfterMovieSkeleton />
      </section>
    </SkeletonRegion>
  );
}
