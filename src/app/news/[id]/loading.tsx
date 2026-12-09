import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** お知らせ詳細の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="お知らせを読み込んでいます">
      <section className={shared.section}>
        <div className={s.wrapper}>
          <div className={s.backLinkWrap}>
            <Bone w={150} h={12} />
          </div>
          <div className={s.articleHeader}>
            <div className={s.articleMeta}>
              <Bone w={64} h={22} shape="pill" />
              <Bone w={96} h={12} />
            </div>
            <Bone w="82%" h={32} style={{ marginTop: 14 }} />
          </div>
          <div className={s.body}>
            {repeat(4, (i) => (
              <BoneText key={i} widths={i === 3 ? ['86%', '40%'] : ['100%', '97%', '94%', '62%']} className={s.bodyP} />
            ))}
          </div>
          <div className={s.prevNext}>
            {repeat(2, (i) => (
              <div key={i} className={s.prevNextItem}>
                <Bone w="100%" h={72} r={10} />
              </div>
            ))}
          </div>
        </div>
      </section>
    </SkeletonRegion>
  );
}
