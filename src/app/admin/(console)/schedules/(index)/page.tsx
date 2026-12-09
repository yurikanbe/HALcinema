import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import PageHeader from '@/components/admin/PageHeader';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { autoFillSchedules } from '../actions';
import ResultNotice from '../ResultNotice';
import ScheduleBlock from '../ScheduleBlock';
import { getWeekSchedule, listMoviesForSelect, listScreens } from '../queries';
import styles from '../schedules.module.css';
import {
  WEEKDAY_LABELS,
  addDays,
  currentBusinessDate,
  isDateString,
  jstDateString,
  jstDateTime,
  jstTimeString,
  mondayOf,
  shortDate,
} from '../time';

export const metadata: Metadata = { title: '上映スケジュール' };

const ROWS = 32; // 9:00〜25:00 を30分刻み
const ROW_PX = 24;

/** 9:00 からの分数を HH:mm にする */
function hhmm(minutesFrom9: number): string {
  const total = (9 * 60 + minutesFrom9) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** 08 上映スケジュール一覧（週カレンダー）。スクリーン・週・映画の絞り込みは URL に持つ */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const raw = await searchParams;
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');

  const today = currentBusinessDate();
  const monday = mondayOf(isDateString(one('week')) ? one('week') : today);
  // スクリーン一覧と週の上映枠を並行して取得
  const requestedScreen = /^\d+$/.test(one('screen')) ? one('screen') : '';
  const [screens, movies, requestedSlots] = await Promise.all([
    listScreens(),
    listMoviesForSelect(),
    requestedScreen ? getWeekSchedule(BigInt(requestedScreen), monday) : null,
  ]);
  const screen = screens.find((s) => s.id === requestedScreen) ?? screens[0];
  const movieId = movies.some((m) => m.id === one('movie')) ? one('movie') : '';

  const slots =
    screen && requestedSlots && screen.id === requestedScreen
      ? requestedSlots
      : screen
        ? await getWeekSchedule(BigInt(screen.id), monday)
        : [];
  const now = new Date();
  const todayStart = jstDateTime(jstDateString(now), '00:00');

  /** スクリーン・週を変えたリンク先 */
  const href = (over: { screen?: string; week?: string }) => {
    const q = new URLSearchParams();
    const s = over.screen ?? screen?.id;
    if (s) q.set('screen', s);
    q.set('week', over.week ?? monday);
    if (movieId) q.set('movie', movieId);
    return `${adminRoutes.schedules()}?${q.toString()}`;
  };

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  return (
    <>
      <PageHeader
        title="上映スケジュール"
        crumbs={[{ label: '上映スケジュール' }]}
        actions={
          <>
            {/* 上映回のないスクリーンだけに組む（登録済みの回は変えない） */}
            {/* 表示中のスクリーンのシアターで開く */}
            <Link
              href={adminRoutes.scheduleBoard({
                theater: screen?.name.split(' ')[0].toLowerCase(),
                date: monday > today ? monday : today,
              })}
              className="adm-btn"
            >
              並べ替えモード
            </Link>
            <form action={autoFillSchedules}>
              <input type="hidden" name="screen" value={screen?.id ?? ''} />
              <input type="hidden" name="week" value={monday} />
              <button type="submit" className="adm-btn" title="上映回のないスクリーンに、今日から2週間分の上映回を組みます">
                空き枠を自動編成
              </button>
            </form>
            <Link href={adminRoutes.scheduleNew({ screenId: screen?.id })} className="adm-btn adm-btn--primary">
              上映を登録
            </Link>
          </>
        }
      />
      <Suspense>
        <ResultNotice />
      </Suspense>

      <nav className={styles.tabs} aria-label="スクリーン">
        {screens.map((s) => (
          <Link
            key={s.id}
            href={href({ screen: s.id })}
            className={`${styles.tab}${s.id === screen?.id ? ` ${styles.tabActive}` : ''}${s.status === 'SUSPENDED' ? ` ${styles.tabSuspended}` : ''}`}
            aria-current={s.id === screen?.id ? 'page' : undefined}
          >
            {s.name}
            {s.status === 'SUSPENDED' ? '（停止）' : ''}
          </Link>
        ))}
      </nav>

      <div className={styles.weekBar}>
        <Link href={href({ week: addDays(monday, -7) })} className="adm-btn">
          ← 前の週
        </Link>
        <Link href={href({ week: mondayOf(today) })} className="adm-btn">
          今週
        </Link>
        <Link href={href({ week: addDays(monday, 7) })} className="adm-btn">
          次の週 →
        </Link>
        <span className={styles.weekLabel}>
          {shortDate(days[0])} 〜 {shortDate(days[6])}
        </span>
        {/* 日付を選ぶと、その日を含む週を表示する。映画の絞り込みも同じフォームで行う */}
        <form method="get" action={adminRoutes.schedules()} className="adm-search" style={{ margin: 0 }}>
          {screen && <input type="hidden" name="screen" value={screen.id} />}
          <div className="adm-field">
            <label className="adm-label" htmlFor="week">
              日付を選ぶ
            </label>
            <input id="week" name="week" type="date" className="adm-input" defaultValue={monday} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="movie">
              映画で絞り込み
            </label>
            <select id="movie" name="movie" className="adm-select" defaultValue={movieId}>
              <option value="">すべて</option>
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="adm-btn">
            表示
          </button>
        </form>
      </div>

      {slots.length === 0 && <p className="adm-empty">{msg('I0005')}</p>}

      <div className={styles.calendar}>
        <div className={styles.headCell} style={{ borderLeft: 0 }} />
        {days.map((d) => (
          <div key={d} className={`${styles.headCell}${d === today ? ` ${styles.headToday}` : ''}`}>
            {shortDate(d)}（{WEEKDAY_LABELS[new Date(`${d}T00:00:00Z`).getUTCDay()]}）
          </div>
        ))}

        <div className={styles.times} aria-hidden="true">
          {Array.from({ length: 17 }, (_, i) => (
            <span key={i} className={styles.timeLabel} style={{ top: i * 2 * ROW_PX }}>
              {9 + i}:00
            </span>
          ))}
        </div>

        {days.map((d, dayIndex) => (
          <div key={d} className={styles.col}>
            {/* 空き時間帯：押すと、その日時で上映スケジュール登録へ（過去・停止中のスクリーンは押せない） */}
            {Array.from({ length: ROWS }, (_, r) => {
              const start = new Date(jstDateTime(d, '09:00').getTime() + r * 30 * 60000);
              const cellStyle = { top: r * ROW_PX };
              const cls = `${styles.cell}${r % 2 === 0 ? ` ${styles.cellFull}` : ''}`;
              if (start < now || !screen || screen.status === 'SUSPENDED') return <span key={r} className={cls} style={cellStyle} />;
              return (
                <Link
                  key={r}
                  className={cls}
                  style={cellStyle}
                  href={adminRoutes.scheduleNew({ screenId: screen.id, date: jstDateString(start), time: jstTimeString(start) })}
                  aria-label={`${shortDate(jstDateString(start))} ${jstTimeString(start)} に上映を登録`}
                />
              );
            })}
            {slots
              .filter((s) => s.dayIndex === dayIndex)
              .map((s) => {
                const rate = s.capacity ? Math.round((s.reservedSeats / s.capacity) * 100) : 0;
                const visibleMinutes = Math.min(s.durationMinutes, ROWS * 30 - s.startMinutes);
                return (
                  <ScheduleBlock
                    key={s.id}
                    href={adminRoutes.scheduleEdit(s.id)}
                    past={s.startTime < todayStart}
                    cancelled={s.status === 'CANCELLED'}
                    dim={!!movieId && s.movieId !== movieId}
                    pick={!!movieId && s.movieId === movieId}
                    top={(s.startMinutes / 30) * ROW_PX}
                    height={Math.max(ROW_PX, (visibleMinutes / 30) * ROW_PX)}
                    title={s.movieTitle}
                    range={`${hhmm(s.startMinutes)}〜${hhmm(s.startMinutes + s.durationMinutes)}`}
                    rate={`${rate}%（${s.reservedSeats}/${s.capacity}席）`}
                  />
                );
              })}
          </div>
        ))}
      </div>
    </>
  );
}
