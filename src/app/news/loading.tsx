import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FilterPillsSk, PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';

/** お知らせ一覧の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="お知らせを読み込んでいます">
      <PageHeroSk hint="News & Campaign" title="お知らせ" lead="キャンペーン情報、イベント、施設に関するお知らせをお届けします。" />
      <section className={shared.section}>
        <FilterPillsSk className={shared.newsFilter} widths={[52, 72, 64, 56, 56]} />
        <div className={shared.newsFeatured} style={{ flexDirection: 'row', gap: 24, padding: 28 }}>
          <div style={{ flex: 1, display: 'grid', gap: 12 }}>
            <Bone w={72} h={22} shape="pill" dark />
            <Bone w="78%" h={26} dark />
            <Bone w={96} h={12} dark />
          </div>
          <div style={{ flex: 1 }}>
            <BoneText widths={['100%', '92%', '64%']} dark />
          </div>
        </div>
        <div className={shared.newsList}>
          {repeat(5, (i) => (
            <div key={i} className={shared.newsCard}>
              <Bone w={64} h={22} shape="pill" />
              <Bone w={['72%', '58%', '80%', '64%', '50%'][i]} h={15} />
              <Bone w={84} h={12} />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
