import Link from 'next/link';
import { listUpcomingShows } from '@/lib/api/screeningService';
import { buildReserveUrl } from '@/lib/reserveData';
import shared from '@/styles/shared.module.css';
import s from './NowShowingBoard.module.css';

/** 上映中・近日上映の一覧。サーバー側で取得して描画する（読み込み中は page の Suspense が表示する） */
export default async function NowShowingBoard() {
  const shows = await listUpcomingShows().catch((e) => {
    console.error('[now-showing] 上映情報の取得に失敗しました', e);
    return [];
  });

  if (shows.length === 0) {
    return (
      <div className={s.empty}>
        現在予約可能な上映はありません。
        <Link href="/schedule" className={shared.btn}>スケジュールを見る</Link>
      </div>
    );
  }

  return (
    <div className={s.grid}>
      {shows.map((show) => (
        <article key={show.screeningId} className={s.card}>
          <div
            className={s.poster}
            style={show.poster ? { backgroundImage: `url('${show.poster}')` } : undefined}
          />
          <div className={s.body}>
            <h2 className={s.title}>{show.movieTitle}</h2>
            <div className={s.meta}>{show.dateLabel}</div>
            <div className={s.meta}>{show.time} 〜 / {show.format}</div>
            <div className={s.meta}>{show.theaterName} · {show.conceptName} {show.screen}</div>
            <div className={s.seats}>空席 {show.remainingSeats} 席</div>
            <div className={s.note}>通常予約料金（2本目価格は鑑賞後画面のみ）</div>
            <Link
              href={buildReserveUrl({
                movieId: show.movieId,
                theaterId: show.theaterId,
                screen: show.screen,
                time: show.time,
                date: show.date,
                format: show.format,
              })}
              className={`${shared.btn} ${shared.btnSolid}`}
            >
              この上映を予約
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
