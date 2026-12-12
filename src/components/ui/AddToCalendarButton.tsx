'use client';

import { downloadBookingIcs, type CalendarEventInput } from '@/lib/booking/calendar';
import s from './AddToCalendarButton.module.css';

/** 予約をカレンダーに追加するボタン（押したときに予定の内容を作る） */
export default function AddToCalendarButton({ buildEvent }: { buildEvent: () => CalendarEventInput }) {
  return (
    <button type="button" className={s.button} onClick={() => downloadBookingIcs(buildEvent())}>
      <svg
        className={s.icon}
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4M12 13.5v4M10 15.5h4" />
      </svg>
      カレンダーに追加
    </button>
  );
}
