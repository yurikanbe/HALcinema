import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { PageHeroSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** アクセスの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="アクセス情報を読み込んでいます">
      <PageHeroSk hint="Access" title="アクセス" lead="名古屋駅から徒歩3分、地下街直結でお越しいただけます。" />
      <section className={shared.section}>
        <div className={s.mapWrap}>
          <Bone w="100%" h={420} r={18} />
        </div>
      </section>
      <section className={shared.section}>
        <Bone w="100%" h={300} r={18} />
      </section>
      <section className={shared.section}>
        <SectionHeadSk hint="By Train" title="電車でお越しの方" />
        <div style={{ display: 'grid', gap: 12 }}>
          {repeat(4, (i) => (
            <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <Bone w={56} h={28} shape="pill" />
              <BoneText widths={[['62%', '48%', '70%', '54%'][i]]} />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
