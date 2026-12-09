import { BackSk, FaqListSkeleton } from '@/components/mypage/MypageSkeletons';
import { SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** マイページのFAQの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="よくある質問を読み込んでいます">
      <PageHeroSk hint="FAQ & Support" title="お問い合わせ・FAQ" lead="よくあるご質問とサポート窓口のご案内です。お気軽にお問い合わせください。" />
      <section className={`${shared.section} ${s.section}`}>
        <BackSk className={s.back} />
        <FaqListSkeleton />
      </section>
    </SkeletonRegion>
  );
}
