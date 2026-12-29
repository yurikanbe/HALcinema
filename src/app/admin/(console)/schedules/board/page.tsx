import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { THEATER_TYPES } from '@/lib/admin/constants';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { getBoardData } from '../queries';
import styles from '../schedules.module.css';
import { WEEKDAY_LABELS, addDays, currentBusinessDate, isDateString, mondayOf, weekdayOf } from '../time';
import ScheduleBoard from './ScheduleBoard';
import CopyDayForm from './CopyDayForm';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';

export const metadata: Metadata = { title: '上映スケジュール（並べ替え）' };

/** 24 上映スケジュール並べ替え。シアターと日付は URL に持つ */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'schedules.edit' });
  const raw = await searchParams;
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');

  const today = currentBusinessDate();
  const theater = THEATER_TYPES.find((t) => t.value === one('theater')) ?? THEATER_TYPES[0];
  const date = isDateString(one('date')) ? one('date') : today;
  const data = await getBoardData(theater.label, theater.value, date);
  const [, m, d] = date.split('-').map(Number);
  const dateLabel = `${m}月${d}日（${WEEKDAY_LABELS[weekdayOf(date)]}）`;
  // 1日分のコピーの結果（件数だけを URL で受け取る）
  /** URL の件数を読む */
  const count = (k: string) => (/^\d{1,4}$/.test(one(k)) ? Number(one(k)) : null);
  const copied = count('copied');

  return (
    <>
      <PageHeader
        title="上映スケジュール（並べ替え）"
        crumbs={[{ label: '上映スケジュール', href: adminRoutes.schedules() }, { label: '並べ替え' }]}
        actions={
          <Link href={`${adminRoutes.schedules()}?week=${mondayOf(date)}`} className="adm-btn">
            週カレンダーに戻る
          </Link>
        }
      />

      <nav className={styles.tabs} aria-label="シアター">
        {THEATER_TYPES.map((t) => (
          <Link
            key={t.value}
            href={adminRoutes.scheduleBoard({ theater: t.value, date })}
            className={`${styles.tab} ${t.value === theater.value ? styles.tabActive : ''}`}
            aria-current={t.value === theater.value ? 'page' : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className={styles.weekBar}>
        <Link href={adminRoutes.scheduleBoard({ theater: theater.value, date: addDays(date, -1) })} className="adm-btn">
          ← 前日
        </Link>
        <Link href={adminRoutes.scheduleBoard({ theater: theater.value, date: today })} className="adm-btn">
          今日
        </Link>
        <Link href={adminRoutes.scheduleBoard({ theater: theater.value, date: addDays(date, 1) })} className="adm-btn">
          翌日 →
        </Link>
        <span className={styles.weekLabel}>{dateLabel}</span>
      </div>

      {copied !== null && <Message kind="info" text={msg('I0039', copied, count('replaced') ?? 0, count('skipped') ?? 0)} />}
      {/* 日付を変えたら入力を初期化する */}
      <CopyDayForm key={date} date={date} theater={theater.value} theaterLabel={theater.label} minDate={addDays(today, 1)} />

      <ScheduleBoard
        // 保存後に読み直した内容で作り直す
        key={`${theater.value}-${date}-${data.screenings.map((x) => `${x.id}:${x.screenId}:${x.start}`).join(',')}`}
        date={date}
        theater={theater.value}
        editable={date >= today}
        screens={data.screens}
        screenings={data.screenings}
        movies={data.movies}
      />
    </>
  );
}
