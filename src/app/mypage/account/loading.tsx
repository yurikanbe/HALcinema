import { AccountPanelSkeleton, BackSk } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 会員情報の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="会員情報を読み込んでいます">
      <PageHeroSk hint="Account" title="会員情報" lead="登録情報の確認・更新ができます。" />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <AccountPanelSkeleton />
      </section>
    </SkeletonRegion>
  );
}
