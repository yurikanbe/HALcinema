import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FeatureTilesSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** シアター紹介の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="シアター紹介を読み込んでいます">
      <div className={s.theatersIntro}>
        <div className={shared.sectionHint}>Theater Collection</div>
        <h1 className={s.theatersIntroTitle}>星と深海、そして静寂</h1>
        <BoneText widths={['72%', '58%']} />
      </div>
      <nav className={s.theaterLocalNav}>
        <div className={s.theaterLocalNavInner}>
          {[96, 96, 96].map((w, i) => (
            <Bone key={i} w={w} h={32} shape="pill" />
          ))}
        </div>
      </nav>
      {repeat(2, (i) => (
        <section key={i} className={shared.section}>
          <Bone w="100%" h={360} r={18} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 24 }}>
            <div style={{ display: 'grid', gap: 12 }}>
              <Bone w="56%" h={28} />
              <BoneText widths={['100%', '92%', '70%']} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignContent: 'flex-start' }}>
              {[84, 96, 72, 88].map((w, j) => (
                <Bone key={j} w={w} h={28} shape="pill" />
              ))}
            </div>
          </div>
        </section>
      ))}
      <section className={shared.section}>
        <SectionHeadSk hint="Seat Philosophy" title="座席の設計" link />
        <FeatureTilesSk />
      </section>
    </SkeletonRegion>
  );
}
