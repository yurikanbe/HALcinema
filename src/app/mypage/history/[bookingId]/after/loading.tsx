import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import s from '@/components/after-movie/AfterFlow.module.css';

/** 鑑賞後の各画面の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="鑑賞後のご案内を読み込んでいます">
      <section className={s.page} aria-hidden="true">
        <div className={s.header}>
          <Bone w={120} h={13} />
          <div className={s.watched}>
            <Bone w="60%" h={15} />
          </div>
        </div>
        <div className={s.intro}>
          <Bone w={200} h={30} />
          <BoneText widths={['56%']} />
        </div>
        <div className={s.choices}>
          {repeat(2, (i) => (
            <div key={i} className={s.choice}>
              <Bone w={72} h={18} shape="pill" />
              <Bone w={['40%', '52%'][i]} h={20} />
              <BoneText widths={['88%', '62%']} />
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
