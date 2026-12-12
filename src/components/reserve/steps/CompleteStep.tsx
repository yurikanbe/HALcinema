'use client';

import { useState } from 'react';
import Link from 'next/link';
import TicketQr from '@/components/ui/TicketQr';
import shared from '@/styles/shared.module.css';
import type { ScreeningSelection } from '@/lib/booking/reserveData';
import AddToCalendarButton from '@/components/ui/AddToCalendarButton';
import type { CompletedBooking } from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface CompleteStepProps {
  selection: ScreeningSelection;
  seatLabels: string[];
  completed: CompletedBooking;
  isAuthenticated: boolean;
}

/** 予約完了（電子チケットと予約番号） */
export default function CompleteStep({ selection, seatLabels, completed, isAuthenticated }: CompleteStepProps) {
  const [copied, setCopied] = useState(false);
  const { bookingNumber, ticketCode } = completed;

  /** カレンダーに入れる予定の内容 */
  const calendarEvent = () => ({
    bookingNumber,
    movieTitle: selection.movieTitle,
    startTime: completed.startTime,
    endTime: completed.endTime,
    location: ['HAL CINEMA', selection.theaterName, selection.conceptName].filter(Boolean).join(' '),
    seatLabels,
    url: isAuthenticated ? `${window.location.origin}/mypage/history` : null,
  });

  /** 予約番号をコピーする */
  const copyBookingNumber = () => {
    navigator.clipboard.writeText(bookingNumber).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className={s.completeWrap}>
      <div className={s.completeStatusHeader}>
        <div className={s.completeStatusIcon}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a1633" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <div className={s.completeStatusLabel}>予約が完了しました</div>
      </div>

      <div className={s.completeTicket}>
        <div className={s.completeTicketHeader}>
          <div className={s.completeTicketEyebrow}>HAL CINEMA</div>
          <div className={s.completeTicketMovie}>{selection.movieTitle}</div>
          <div className={s.completeTicketTheater}>
            {selection.theaterName} / {selection.conceptName}
          </div>
        </div>

        <div className={s.completeTicketPerforation}>
          <div className={s.completeTicketNotchLeft} />
          <div className={s.completeTicketNotchRight} />
        </div>

        <div className={s.completeTicketDetails}>
          <div>
            <div className={s.completeTicketLabel}>日付</div>
            <div className={s.completeTicketValue}>{selection.dateLabel}</div>
          </div>
          <div>
            <div className={s.completeTicketLabel}>時間</div>
            <div className={s.completeTicketValue}>{selection.time}</div>
          </div>
          <div>
            <div className={s.completeTicketLabel}>座席</div>
            <div className={s.completeTicketValue}>{seatLabels.join(' ')}</div>
          </div>
          <div>
            <div className={s.completeTicketLabel}>スクリーン</div>
            <div className={s.completeTicketValue}>{selection.screen}</div>
          </div>
        </div>

        <div className={s.completeStatusArea}>
          <div className={s.completeQrLabel}>入場用 QRコード</div>
          {ticketCode && <TicketQr value={ticketCode} className={s.completeQrSvg} />}
          <button type="button" className={s.completeRef} onClick={copyBookingNumber}>
            {bookingNumber}
          </button>
          <div className={s.completeRefLabel}>{copied ? 'コピーしました' : '予約番号（タップでコピー）'}</div>
        </div>
      </div>

      <p className={s.completeNote}>
        当日はこのQRコードを入口でご提示ください。
        <br />
        電子チケットはマイページからいつでもご確認いただけます。
      </p>

      {completed.startTime && completed.endTime && (
        <div className={s.completeCalendar}>
          <AddToCalendarButton buildEvent={calendarEvent} />
        </div>
      )}

      <div className={s.completeActions}>
        {isAuthenticated && (
          <Link href="/mypage/history" className={`${shared.btn} ${shared.btnSolid} ${s.btnWide}`}>
            予約履歴を見る
          </Link>
        )}
      </div>
    </div>
  );
}
