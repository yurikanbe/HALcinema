import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';

/** 開発ラボの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="開発ラボを読み込んでいます">
      <PageHeroSk hint="Development" title="開発ラボ" />
      <section className={shared.section}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          {repeat(4, (i) => (
            <div key={i} style={{ display: 'grid', gap: 10, padding: 20, borderRadius: 14, border: '1px solid rgba(200, 164, 91, 0.2)' }}>
              <Bone w="48%" h={16} />
              <BoneText widths={['80%', '60%']} />
              <Bone w={120} h={38} r={2} />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
