'use client';

import Link from 'next/link';
import { useState } from 'react';
import styles from './schedules.module.css';

/** 週カレンダーの上映枠（過去の枠と、href のない枠＝編集できない人には閲覧のみ） */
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
  href?: string;
  past: boolean;
  cancelled: boolean;
  dim: boolean;
  pick: boolean;
  top: number;
  height: number;
  title: string;
  range: string;
  /** 予約率の表示（例：'45%（90/200席）'） */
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

  if (!past && href) {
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
