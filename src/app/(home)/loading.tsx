import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FeatureTilesSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from '../page.module.css';

/** トップページの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="トップページを読み込んでいます">
      <section className={s.heroBrand}>
        <div className={s.hbBg}>
          <div className={s.hbBgHalo} />
        </div>
        <div className={s.hbLogotype}>
          <Bone w="clamp(180px, 30vw, 420px)" h="clamp(70px, 11vw, 150px)" r={12} dark />
          <Bone w={160} h={14} dark style={{ margin: '18px 0 26px' }} />
        </div>
        <div className={s.hbTheaters}>
          {repeat(3, (i) => (
            <Bone key={i} w="100%" h="100%" r={14} dark style={{ flex: 1 }} />
          ))}
        </div>
      </section>

      <section className={shared.section}>
        <SectionHeadSk hint="Now Showing" title="上映中の注目作" link />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1fr) 2fr', gap: 24, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 12 }}>
            <Bone w={72} h={20} shape="pill" />
            <Bone w="80%" h={26} />
            <BoneText widths={['100%', '88%', '52%']} />
          </div>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
            {repeat(4, (i) => (
              <Bone key={i} w="22%" r={14} style={{ aspectRatio: '2 / 3' }} />
            ))}
          </div>
        </div>
      </section>

      <section className={shared.section}>
        <SectionHeadSk hint="Theater Experience" title="劇場紹介" link />
        <div className={s.lobbyShowcase}>
          <Bone w="100%" r="16px 0 0 16px" style={{ aspectRatio: '4 / 3' }} />
          <div style={{ display: 'grid', gap: 12, padding: '0 24px' }}>
            <Bone w="70%" h={22} />
            <BoneText widths={['100%', '94%', '62%']} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[96, 84, 80, 76].map((w, i) => (
                <Bone key={i} w={w} h={24} shape="pill" />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={shared.section}>
        <SectionHeadSk hint="Original Services" title="オリジナル機能" />
        <FeatureTilesSk />
      </section>
    </SkeletonRegion>
  );
}
