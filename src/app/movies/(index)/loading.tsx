import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FilmGridSk, FilterPillsSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from '../page.module.css';

/** 作品一覧の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="作品一覧を読み込んでいます">
      <div className={s.moviesHero}>
        <div className={s.moviesHeroHeader}>
          <div className={s.moviesHeroEyebrow}>Movie Lineup</div>
          <h1 className={s.moviesHeroTitle}>上映ラインナップ</h1>
        </div>
        <div className={s.topCarousel} style={{ display: 'flex', gap: 16, justifyContent: 'center', alignItems: 'center' }}>
          {repeat(5, (i) => (
            <Bone key={i} w={i === 2 ? 220 : 160} r={14} style={{ aspectRatio: '2 / 3', opacity: i === 2 ? 1 : 0.7 }} />
          ))}
        </div>
      </div>
      <section className={shared.section}>
        <div className={shared.sectionHead}>
          <div>
            <div className={shared.sectionHint}>Now Showing</div>
            <h2 className={shared.sectionTitle}>上映中</h2>
          </div>
          <FilterPillsSk className={shared.moviesFilter} widths={[52, 56, 64, 56, 72]} />
        </div>
        <FilmGridSk count={8} />
      </section>
      <div className={shared.sectionDivider} />
      <section className={shared.section}>
        <SectionHeadSk hint="Coming Soon" title="近日公開" />
        <FilmGridSk count={4} />
      </section>
    </SkeletonRegion>
  );
}
