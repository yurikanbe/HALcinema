'use client';

import Link from 'next/link';
import { useState } from 'react';
import styles from './schedules.module.css';

/**
 * 週カレンダーの上映枠。
 * 今日以降の枠は上映スケジュール編集へ移動する。過去の枠は編集に進まず、押すと
 * ポップアップ（作品名・時間・予約率）を出す（閲覧のみ）。
 */
export default function ScheduleBlock({
  href,
  past,
  cancelled,
  dim,
  pick,
  top,
  height,
  title,
  range,
  rate,
}: {
  href: string;
  past: boolean;
  cancelled: boolean;
  dim: boolean;
  pick: boolean;
  top: number;
  height: number;
  title: string;
  range: string;
  /** 予約率の表示（例：'45%（36/80席）'） */
  rate: string;
}) {
  const [open, setOpen] = useState(false);
  const className = [
    styles.block,
    cancelled ? styles.blockCancelled : '',
    past ? styles.blockPast : '',
    dim ? styles.blockDim : '',
    pick ? styles.blockPick : '',
  ].join(' ');
  const style = { top, height };
  const body = (
    <>
      <span className={styles.blockTitle}>{cancelled ? `【中止】${title}` : title}</span>
      <span>{range}</span>
      {height >= 60 && <span style={{ display: 'block' }}>予約率 {rate}</span>}
    </>
  );

  if (!past) {
    return (
      <Link href={href} className={className} style={style} title={`${title}　${range}　予約率 ${rate}`}>
        {body}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-expanded={open}
      onClick={() => setOpen((v) => !v)}
      onBlur={() => setOpen(false)}
    >
      {body}
      {open && (
        <span className={styles.popup} role="status">
          <strong style={{ display: 'block' }}>{title}</strong>
          <span style={{ display: 'block' }}>{range}</span>
          <span style={{ display: 'block' }}>予約率 {rate}</span>
          {cancelled && <span style={{ display: 'block', color: 'var(--adm-red)' }}>中止</span>}
        </span>
      )}
    </button>
  );
}
