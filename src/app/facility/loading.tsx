import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FeatureTilesSk, PageHeroSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 施設案内の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="施設案内を読み込んでいます">
      <PageHeroSk hint="Facility Guide" title="施設案内" lead="HAL CINEMAのフロアマップと各種施設・設備のご案内です。" />
      <div className={s.lobbyBanner}>
        <Bone w="100%" h={320} r={0} />
      </div>
      <section className={shared.section}>
        <SectionHeadSk hint="Floor Guide" title="フロアガイド" />
        <div className={s.floorContent}>
          <div className={s.floorMapWrap}>
            <Bone w="100%" r={14} style={{ aspectRatio: '4 / 3' }} />
          </div>
          <div className={s.floorList}>
            {repeat(4, (i) => (
              <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '12px 0' }}>
                <Bone w={44} h={44} r={10} />
                <div style={{ flex: 1, display: 'grid', gap: 8 }}>
                  <Bone w="40%" h={14} />
                  <Bone w="76%" h={11} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className={shared.section}>
        <SectionHeadSk hint="Amenities" title="設備・サービス" />
        <FeatureTilesSk count={6} />
      </section>
    </SkeletonRegion>
  );
}
