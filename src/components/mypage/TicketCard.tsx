'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { BookingView } from '@/lib/booking/bookingTypes';
import shared from '@/styles/shared.module.css';
import s from './TicketCard.module.css';
import { formatJstFullDate, formatJstTime } from '@/lib/jstDate';
import TicketQr from '@/components/ui/TicketQr';
import type { TicketQrData } from '@/lib/booking/ticketQr';
import AddToCalendarButton from '@/components/ui/AddToCalendarButton';

interface TicketCardProps {
  booking: BookingView;
  /** 入場用 QR の文字列（使えないチケットは null） */
  ticketQr: TicketQrData | null;
  foodHref?: string;
}

/** 電子チケット（foodHref があれば館内フードの注文ボタンを出す） */
export default function TicketCard({ booking, ticketQr, foodHref }: TicketCardProps) {
  const [isQrExpanded, setIsQrExpanded] = useState(false);
  const seatLabels = booking.bookingSeats.map((seat) => `${seat.seat.rowLabel}${seat.seat.seatNumber}`);
  const { screening } = booking;

  /** カレンダーに入れる予定の内容 */
  const calendarEvent = () => ({
    bookingNumber: booking.bookingNumber,
    movieTitle: screening.movie.titleJa,
    startTime: screening.startTime,
    endTime: screening.endTime ?? screening.startTime,
    location: ['HAL CINEMA', screening.screen.theater?.name, screening.screen.conceptName].filter(Boolean).join(' '),
    seatLabels,
    url: `${window.location.origin}/mypage/history/${booking.id}/ticket`,
  });

  return (
    <>
      <div className={s.card}>
        <div className={s.header}>
          <div className={s.eyebrow}>HAL CINEMA — E-TICKET</div>
          <div className={s.movie}>{booking.screening.movie.titleJa}</div>
          <div className={s.theater}>
            {booking.screening.screen.theater?.name} / {booking.screening.screen.conceptName}
          </div>
        </div>

        <div className={s.perforation}>
          <div className={s.notchLeft} />
          <div className={s.notchRight} />
        </div>

        <div className={s.details}>
          <div>
            <div className={s.detailLabel}>日付</div>
            <div className={s.detailValue}>{formatJstFullDate(booking.screening.startTime)}</div>
          </div>
          <div>
            <div className={s.detailLabel}>時間</div>
            <div className={s.detailValue}>{formatJstTime(booking.screening.startTime)}</div>
          </div>
          <div>
            <div className={s.detailLabel}>座席</div>
            <div className={s.detailValue}>
              {seatLabels.join(' ')}
            </div>
          </div>
          <div>
            <div className={s.detailLabel}>スクリーン</div>
            <div className={s.detailValue}>Screen {booking.screening.screen.screenNumber}</div>
          </div>
        </div>

        {ticketQr ? (
          <button
            type="button"
            className={s.qrArea}
            onClick={() => setIsQrExpanded(true)}
            aria-label="QRコードを拡大表示"
          >
            <div className={s.qrLabel}>入場用 QRコード</div>
            <TicketQr qr={ticketQr} className={s.qrSvg} />
            <div className={s.ref}>{booking.bookingNumber}</div>
            <div className={s.qrHint}>タップして拡大</div>
          </button>
        ) : (
          <div className={s.qrArea}>
            <div className={s.qrUnavailable}>このチケットは入場に使えません</div>
            <div className={s.ref}>{booking.bookingNumber}</div>
          </div>
        )}
      </div>

      {ticketQr && (
        <div className={s.calendarRow}>
          <AddToCalendarButton buildEvent={calendarEvent} />
        </div>
      )}

      <div className={s.actions}>
        {foodHref && (
          <Link href={foodHref} className={`${shared.btn} ${shared.btnSolid} ${s.actionBtn}`}>
            館内フードを注文する
          </Link>
        )}
        <Link href="/mypage/history" className={`${shared.btn} ${s.actionBtn}`}>
          予約履歴
        </Link>
      </div>

      {isQrExpanded && (
        <div
          className={s.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="拡大したチケット"
          onClick={() => setIsQrExpanded(false)}
        >
          <div className={s.overlayCard} onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className={s.overlayClose}
              onClick={() => setIsQrExpanded(false)}
              aria-label="閉じる"
            >
              ×
            </button>
            <div className={s.overlayMovie}>{booking.screening.movie.titleJa}</div>
            <div className={s.overlayDetail}>
              {formatJstFullDate(booking.screening.startTime)} {formatJstTime(booking.screening.startTime)}
            </div>
            <div className={s.overlayDetail}>
              {seatLabels.join(' ')}
            </div>
            {ticketQr && <TicketQr qr={ticketQr} className={s.overlayQrSvg} />}
            <div className={s.ref}>{booking.bookingNumber}</div>
          </div>
        </div>
      )}
    </>
  );
}
