'use client';

import shared from '@/styles/shared.module.css';
import { formatYen, TICKET_TYPES, type ScreeningSelection, type TicketType } from '@/lib/booking/reserveData';
import type { ApprovedBookingSeat, BuyoutRequest, SeatPricer, SelectedSeat } from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface ConfirmStepProps {
  themeClass: string;
  stepNumber: number;
  selection: ScreeningSelection;
  isAuthenticated: boolean;
  guest: { name: string; email: string; error: string | null };
  onGuestChange: (field: 'name' | 'email', value: string) => void;
  seatMoveFee: number;
  ticketTypes: TicketType[];
  selectedSeats: SelectedSeat[];
  activeBuyouts: BuyoutRequest[];
  approvedBookingSeats: ApprovedBookingSeat[];
  buyoutTicketOf: (seatId: string) => string;
  isBuyoutPremium: (seatLabel: string) => boolean;
  priceOf: SeatPricer;
  totalAmount: number;
  hasBuyoutRequests: boolean;
  isSubmitting: boolean;
  canPay: boolean;
  onBack: () => void;
  onSubmit: () => void;
}

/** 予約内容の確認と確定 */
export default function ConfirmStep(props: ConfirmStepProps) {
  const { selection, guest, ticketTypes, priceOf, seatMoveFee } = props;
  /** 券種 ID から券種を引く */
  const ticketOf = (ticketTypeId: string) => ticketTypes.find((t) => t.id === ticketTypeId) ?? TICKET_TYPES[0];

  return (
    <div className={`${s.panel} ${props.themeClass}`}>
      <div className={s.panelHead}>
        <div className={shared.sectionHint}>Step {props.stepNumber}</div>
        <h2 className={s.panelTitle}>予約内容の確認</h2>
        <p className={s.panelLead}>予約内容をご確認のうえ、お支払いへお進みください。</p>
      </div>

      <div className={s.confirmCard}>
        <div className={s.confirmRow}>
          <span>作品</span>
          <strong>{selection.movieTitle}</strong>
        </div>
        <div className={s.confirmRow}>
          <span>日時</span>
          <strong>
            {selection.dateLabel} {selection.time}〜
          </strong>
        </div>
        <div className={s.confirmRow}>
          <span>スクリーン</span>
          <strong>
            {selection.conceptName} / {selection.screen}
          </strong>
        </div>
        <div className={s.confirmRow}>
          <span>形式</span>
          <strong>{selection.format}</strong>
        </div>
      </div>

      {!props.isAuthenticated && (
        <div className={s.confirmCard}>
          <div className={s.panelHead}>
            <h3 className={s.panelTitle} style={{ fontSize: 16 }}>
              ご予約者様情報
            </h3>
          </div>
          {guest.error && <div className={s.seatMessage}>{guest.error}</div>}
          <label className={s.guestField}>
            <span>お名前</span>
            <input
              className={s.guestInput}
              type="text"
              value={guest.name}
              onChange={(e) => props.onGuestChange('name', e.target.value)}
              required
            />
          </label>
          <label className={s.guestField}>
            <span>メールアドレス</span>
            <input
              className={s.guestInput}
              type="email"
              value={guest.email}
              onChange={(e) => props.onGuestChange('email', e.target.value)}
              required
            />
          </label>
        </div>
      )}

      <div className={s.confirmSeats}>
        {props.approvedBookingSeats.map((seat) => (
          <div key={`approved-${seat.seatLabel}`} className={s.confirmSeatRow}>
            <span>{seat.seatLabel} · 交換承認済み</span>
            <span>{seat.ticketTypeName}</span>
            <strong>{formatYen(seat.unitPrice)}</strong>
          </div>
        ))}
        {props.selectedSeats.map((item) => (
          <div key={item.seat.id} className={s.confirmSeatRow}>
            <span>
              {item.seat.id}
              {item.seat.isPremium ? ' · プレミアム' : ''}
            </span>
            <span>{ticketOf(item.ticketTypeId).nameJa}</span>
            <strong>{formatYen(priceOf(item.ticketTypeId, item.seat.isPremium))}</strong>
          </div>
        ))}
        {props.activeBuyouts
          .filter((req) => req.status === 'PENDING')
          .map((req) => {
            const ticketTypeId = props.buyoutTicketOf(req.seatId);
            const isPremium = props.isBuyoutPremium(req.seatLabel);
            return (
              <div key={`pending-ticket-${req.requestId || req.seatId}`} className={s.confirmSeatRow}>
                <span>
                  {req.seatLabel} · 交換（承認待ち）
                  {isPremium ? ' · プレミアム' : ''}
                </span>
                <span>{ticketOf(ticketTypeId).nameJa}</span>
                <strong>{formatYen(priceOf(ticketTypeId, isPremium))}</strong>
              </div>
            );
          })}
        {props.activeBuyouts.map((req) => (
          <div key={`fee-${req.requestId || req.seatId}`} className={s.confirmSeatRow}>
            <span>交換リクエスト — {req.seatLabel}</span>
            <span>{req.status === 'APPROVED' ? '承認済み' : '承認待ち'}</span>
            <strong>{formatYen(seatMoveFee)}</strong>
          </div>
        ))}
      </div>

      <div className={s.totalBar}>
        <span>お支払い合計</span>
        <strong>{formatYen(props.totalAmount)}</strong>
      </div>

      <div className={s.prototypeNote}>
        座席料金と交換リクエスト料をまとめて決済します。承認待ちの交換席はチケット代も前払いです。
        リクエストが<strong>拒否</strong>された場合は予約全体を<strong>全額返金</strong>します。
      </div>

      <div className={s.actions}>
        <button type="button" className={shared.btn} onClick={props.onBack}>
          {props.hasBuyoutRequests ? '交換確認に戻る' : '券種に戻る'}
        </button>
        <button
          type="button"
          className={`${shared.btn} ${shared.btnSolid} ${s.submitBtn}`}
          disabled={props.isSubmitting || !props.canPay}
          onClick={props.onSubmit}
        >
          {props.isSubmitting && <span className={s.spinner} aria-hidden="true" />}
          {props.isSubmitting ? '予約処理中' : '予約を確定する'}
        </button>
      </div>
    </div>
  );
}
