import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from '../page.module.css';

/** マイページの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="マイページを読み込んでいます">
      <section className={s.sectionMember}>
        <div className={s.mpHero}>
          <div className={s.mpHeroContent}>
            <Bone w={76} h={76} shape="circle" dark />
            <div className={s.mpHeroInfo}>
              <div className={s.mpTier}>Member</div>
              <Bone w={180} h={26} dark style={{ margin: '8px 0' }} />
              <Bone w={110} h={12} dark />
            </div>
          </div>
          <div className={s.mpStats}>
            {['来場回数', '予約件数'].map((label) => (
              <div key={label} className={s.mpStat}>
                <Bone w={40} h={28} dark style={{ margin: '0 auto 6px' }} />
                <div className={s.mpStatLabel}>{label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className={s.menuHead}>
          <div className={shared.sectionHint}>Menu</div>
          <h2 className={shared.sectionTitle}>メニュー</h2>
        </div>
        <div className={s.mpMenuGrid}>
          {repeat(5, (i) => (
            <div key={i} className={s.mpMenuCard}>
              <Bone w={42} h={42} r={12} />
              <Bone w={['44%', '58%', '28%', '40%', '62%'][i]} h={16} />
              <Bone w="72%" h={11} />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
