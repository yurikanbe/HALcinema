import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FilmGridSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 作品詳細の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="作品の詳細を読み込んでいます">
      <section className={shared.section}>
        <div className={s.backLink}>
          <Bone w={132} h={12} />
        </div>
        <div className={shared.movieHeroGrid}>
          <Bone w={280} r={14} style={{ flex: '0 0 280px', aspectRatio: '212 / 300' }} />
          <div style={{ flex: '1 1 320px', display: 'grid', gap: 14, alignContent: 'start' }}>
            <Bone w={96} h={12} />
            <Bone w="72%" h={36} />
            <div className={shared.movieChips}>
              {[64, 56, 72].map((w, i) => (
                <Bone key={i} w={w} h={26} shape="pill" />
              ))}
            </div>
            <BoneText widths={['100%', '96%', '92%', '58%']} fontSize={15} />
            <div className={s.castBlock}>
              <div className={shared.subHeading}>出演</div>
              <div className={shared.castList}>
                {[84, 72, 96, 64, 80].map((w, i) => (
                  <Bone key={i} w={w} h={28} shape="pill" />
                ))}
              </div>
            </div>
            <div className={s.directorBlock}>
              <div className={shared.subHeading}>監督</div>
              <div className={shared.castList}>
                <Bone w={88} h={28} shape="pill" />
              </div>
            </div>
            <Bone w={180} h={42} r={2} />
          </div>
        </div>
      </section>
      <section className={shared.section}>
        <SectionHeadSk hint="Showtime" title="本日の上映スケジュール" link />
        <div className={shared.scheduleGrid}>
          {repeat(3, (i) => (
            <div key={i} className={shared.scheduleTheater}>
              <div className={shared.scheduleTheaterHeader}>
                <Bone w={120} h={16} />
                <Bone w={56} h={20} shape="pill" />
              </div>
              <div className={shared.timeSlots}>
                {repeat(4, (j) => (
                  <Bone key={j} w={76} h={52} r={8} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className={shared.section}>
        <SectionHeadSk hint="Same Genre" title="同ジャンルの作品" link />
        <FilmGridSk count={4} />
      </section>
    </SkeletonRegion>
  );
}
