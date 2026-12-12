import type { Metadata } from 'next';
import ScheduleTimeline from '@/components/movies/ScheduleTimeline';
import { getPublicSchedule } from '@/lib/movies/publicSchedule';
import { getMovies } from '@/lib/movies/catalog';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | 上映スケジュール',
};

/** 上映スケジュールページ */
export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ theater?: string }>;
}) {
  const [{ theater }, days, movies] = await Promise.all([searchParams, getPublicSchedule(), getMovies()]);
  // 上映枠の背景に使うポスターと色
  const looks = Object.fromEntries(
    movies.map((m) => [m.id, { poster: m.poster, solid: m.colors!.solid, fade: m.colors!.fade }]),
  );

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Showtime</div>
        <h1 className={shared.pageHeroTitle}>上映スケジュール</h1>
        <p className={shared.pageHeroLead}>
          日付を選択し、シアターで絞り込んで上映時間をご確認ください。
          回をクリックするとオンライン予約へ進めます。
        </p>
      </section>

      <section className={`${shared.section} ${s.sectionPt}`}>
        <ScheduleTimeline days={days} looks={looks} initialTheater={theater} />
      </section>
    </>
  );
}
