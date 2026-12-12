import type { Metadata } from 'next';
import ReserveFlow from '@/components/reserve/ReserveFlow';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

export const metadata: Metadata = {
  title: 'HAL CINEMA | オンライン予約',
};

/** オンライン予約ページ */
export default async function ReservePage({
  searchParams,
}: {
  searchParams: Promise<{
    movieId?: string;
    theater?: string;
    screen?: string;
    time?: string;
    date?: string;
    format?: string;
  }>;
}) {
  const params = await searchParams;

  return (
    <>
      <section className={shared.pageHero}>
        <div className={shared.sectionHint}>Online Reservation</div>
        <h1 className={shared.pageHeroTitle}>オンライン予約</h1>
      </section>

      <section className={`${shared.section} ${s.section}`}>
        <ReserveFlow initialParams={params} />
      </section>
    </>
  );
}
