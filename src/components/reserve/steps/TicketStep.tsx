'use client';

import shared from '@/styles/shared.module.css';
import { formatYen, type TicketType } from '@/lib/booking/reserveData';
import type { ApprovedBookingSeat, BuyoutRequest, SeatPricer, SelectedSeat } from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface TicketStepProps {
  themeClass: string;
  seatMoveFee: number;
  ticketTypes: TicketType[];
  selectedSeats: SelectedSeat[];
  activeBuyouts: BuyoutRequest[];
  approvedBookingSeats: ApprovedBookingSeat[];
  /** 承認待ちの交換席の券種（seatId → 券種） */
  buyoutTicketOf: (seatId: string) => string;
  isBuyoutPremium: (seatLabel: string) => boolean;
  priceOf: SeatPricer;
  pendingBuyoutTicketFees: number;
  totalAmount: number;
  onChangeSeatTicket: (seatId: string, ticketTypeId: string) => void;
  onChangeBuyoutTicket: (seatId: string, ticketTypeId: string) => void;
  onBack: () => void;
  onNext: () => void;
}

/** 手順3: 座席ごとに券種を選ぶ */
export default function TicketStep(props: TicketStepProps) {
  const { seatMoveFee, ticketTypes, selectedSeats, activeBuyouts, approvedBookingSeats, priceOf } = props;
  const pendingBuyouts = activeBuyouts.filter((req) => req.status === 'PENDING');

  return (
    <div className={`${s.panel} ${props.themeClass}`}>
      <div className={s.panelHead}>
        <div className={shared.sectionHint}>Step 3</div>
        <h2 className={s.panelTitle}>券種を選択</h2>
        <p className={s.panelLead}>
          {selectedSeats.length > 0 || pendingBuyouts.length > 0
            ? '座席ごとに券種をお選びください。承認待ちの交換席もチケット代を前払いします。'
            : '空席の選択がありません。承認済みの交換席とリクエスト料は確認画面でまとめてお支払いします。'}
        </p>
      </div>

      {activeBuyouts.length > 0 && (
        <div className={s.exchangeOnlyNote}>
          承認待ちの交換席は<strong>チケット代＋交換リクエスト料（¥{seatMoveFee}/件）</strong>を前払いします。
          リクエストが<strong>拒否</strong>された場合は<strong>予約全体を全額返金</strong>します。
          ご自身で取り消した場合や、承諾時の連鎖キャンセル分は該当席のみ返金されます。
        </div>
      )}

      <div className={s.ticketList}>
        {pendingBuyouts.map((req) => {
          const isPremium = props.isBuyoutPremium(req.seatLabel);
          return (
            <div key={`buyout-ticket-${req.requestId || req.seatId}`} className={s.ticketRow}>
              <div className={s.ticketRowSeat}>
                <span className={s.ticketRowLabel}>交換・承認待ち</span>
                <strong>
                  {req.seatLabel}
                  {isPremium ? '（プレミアム）' : ''}
                </strong>
              </div>
              <select
                className={s.ticketSelect}
                value={props.buyoutTicketOf(req.seatId)}
                onChange={(e) => props.onChangeBuyoutTicket(req.seatId, e.target.value)}
              >
                {ticketTypes.map((ticket) => (
                  <option key={ticket.id} value={ticket.id}>
                    {ticket.nameJa} — {formatYen(priceOf(ticket.id, isPremium))}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
        {selectedSeats.map((item) => (
          <div key={item.seat.id} className={s.ticketRow}>
            <div className={s.ticketRowSeat}>
              <span className={s.ticketRowLabel}>座席</span>
              <strong>
                {item.seat.id}
                {item.seat.isPremium ? '（プレミアム）' : ''}
              </strong>
            </div>
            <select
              className={s.ticketSelect}
              value={item.ticketTypeId}
              onChange={(e) => props.onChangeSeatTicket(item.seat.id, e.target.value)}
            >
              {ticketTypes.map((ticket) => (
                <option key={ticket.id} value={ticket.id}>
                  {ticket.nameJa} — {formatYen(priceOf(ticket.id, item.seat.isPremium))}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {approvedBookingSeats.length > 0 && (
        <div className={s.pendingMoveList}>
          <div className={s.pendingMoveTitle}>承認済みの交換席</div>
          {approvedBookingSeats.map((seat) => (
            <div key={seat.seatLabel} className={s.pendingMoveRow}>
              <span>
                座席 <strong>{seat.seatLabel}</strong> — {seat.ticketTypeName}
              </span>
              <strong>{formatYen(seat.unitPrice)}</strong>
            </div>
          ))}
        </div>
      )}

      {activeBuyouts.length > 0 && (
        <div className={s.pendingMoveList}>
          <div className={s.pendingMoveTitle}>交換リクエスト料</div>
          {activeBuyouts.map((req) => (
            <div key={req.requestId || req.seatId} className={s.pendingMoveRow}>
              <span>
                {req.seatLabel}（{req.status === 'APPROVED' ? '承認済み' : '承認待ち'}）
              </span>
              <strong>{formatYen(seatMoveFee)}</strong>
            </div>
          ))}
          {pendingBuyouts.length > 0 && (
            <div className={s.pendingMoveRow}>
              <span>承認待ち交換席のチケット代（前払い）</span>
              <strong>{formatYen(props.pendingBuyoutTicketFees)}</strong>
            </div>
          )}
        </div>
      )}

      <div className={s.totalBar}>
        <span>合計（税込）</span>
        <strong>{formatYen(props.totalAmount)}</strong>
      </div>

      <div className={s.actions}>
        <button type="button" className={shared.btn} onClick={props.onBack}>
          座席に戻る
        </button>
        <button type="button" className={`${shared.btn} ${shared.btnSolid}`} onClick={props.onNext}>
          内容を確認
        </button>
      </div>
    </div>
  );
}
