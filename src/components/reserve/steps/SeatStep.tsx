'use client';

import shared from '@/styles/shared.module.css';
import { formatYen, MAX_SEATS_PER_BOOKING, PREMIUM_SURCHARGE, type ScreeningSelection, type SeatCell } from '@/lib/booking/reserveData';
import {
  formatMinutesRemaining,
  type BuyoutRequest,
  type ScreeningSeatDetail,
  type ScreeningUrgency,
  type SelectedSeat,
} from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface SeatStepProps {
  selection: ScreeningSelection;
  themeClass: string;
  seatMoveFee: number;
  isAuthenticated: boolean;
  urgency: ScreeningUrgency | null;
  loadingSeats: boolean;
  seatMessage: string | null;
  seatGrid: SeatCell[];
  seatRows: string[];
  seatDetailsByLabel: Map<string, ScreeningSeatDetail>;
  occupied: Set<string>;
  selectedSeats: SelectedSeat[];
  activeBuyouts: BuyoutRequest[];
  pendingBuyoutSeatIds: Set<string>;
  blockedBuyoutSeatIds: Set<string>;
  buyoutTargetSeatId: string | null;
  isSendingBuyout: boolean;
  canProceed: boolean;
  onSeatClick: (seat: SeatCell) => void;
  onClearBuyoutTarget: () => void;
  onSendBuyout: () => void;
  onCancelBuyout: (requestId: string) => void;
  onBack: () => void;
  onNext: () => void;
}

/** 手順2: 座席を選ぶ（予約済みの席には交換リクエストを送れる） */
export default function SeatStep(props: SeatStepProps) {
  const {
    selection,
    themeClass,
    seatMoveFee,
    isAuthenticated,
    urgency,
    seatGrid,
    seatDetailsByLabel,
    occupied,
    selectedSeats,
    activeBuyouts,
    pendingBuyoutSeatIds,
    blockedBuyoutSeatIds,
    buyoutTargetSeatId,
  } = props;
  const pendingBuyouts = activeBuyouts.filter((item) => item.status === 'PENDING');
  const approvedBuyouts = activeBuyouts.filter((item) => item.status === 'APPROVED');

  return (
    <div className={`${s.panel} ${themeClass}`}>
      <div className={s.summaryBar}>
        <div>
          <div className={s.summaryEyebrow}>{selection.dateLabel}</div>
          <div className={s.summaryTitle}>{selection.movieTitle}</div>
          <div className={s.summaryMeta}>
            {selection.conceptName} · {selection.screen} · {selection.time} 開始 · {selection.format}
          </div>
        </div>
        {selection.poster && <div className={s.summaryPoster} style={{ backgroundImage: `url('${selection.poster}')` }} />}
      </div>

      <div className={s.panelHead}>
        <div className={shared.sectionHint}>Step 2</div>
        <h2 className={s.panelTitle}>座席を選択</h2>
        <p className={s.panelLead}>
          空席を選ぶと予約確定時に座席を確保します。先約済みの席（ログイン時）はクリックして
          <strong>座席交換リクエスト</strong>（¥{seatMoveFee}/件）を送れます。
        </p>
      </div>

      <div className={s.legend}>
        <span className={`${s.legendItem} ${s.legendAvailable}`}>選択可</span>
        <span className={`${s.legendItem} ${s.legendSelected}`}>選択中</span>
        <span className={`${s.legendItem} ${s.legendTaken}`}>先約あり</span>
        {isAuthenticated && (
          <>
            <span className={`${s.legendItem} ${s.legendMoveable}`}>交換可</span>
            <span className={`${s.legendItem} ${s.legendMovePending}`}>交換待ち</span>
          </>
        )}
        <span className={`${s.legendItem} ${s.legendPremium}`}>プレミアム（+{formatYen(PREMIUM_SURCHARGE)}）</span>
        <span className={`${s.legendItem} ${s.legendAccessible}`}>車椅子</span>
      </div>

      {!isAuthenticated && (
        <div className={s.exchangeOnlyNote}>
          座席交換リクエストは<strong>ログイン</strong>が必要です。ゲスト予約の場合は空席のみ選択できます。
        </div>
      )}

      {urgency?.kind === 'unlikely' && isAuthenticated && (
        <div className={s.buyoutUrgencyWarn} role="alert">
          上映まで残り約 {formatMinutesRemaining(urgency.minutesUntil)} です。 交換リクエストは承認されにくい可能性があります。
        </div>
      )}

      {props.loadingSeats && <div className={s.seatMessage}>座席の最新状況を読み込んでいます…</div>}

      {props.seatMessage && <div className={s.seatMessage}>{props.seatMessage}</div>}

      <div className={s.screenStage}>
        <div className={s.screenLabel}>SCREEN</div>
      </div>

      <div className={s.seatMapWrap}>
        <div className={s.seatMap}>
          {props.seatRows.map((row) => (
            <div key={row} className={s.seatRow}>
              <span className={s.rowLabel}>{row}</span>
              <div className={s.seatRowSeats}>
                {seatGrid
                  .filter((seat) => seat.row === row)
                  .map((seat) => {
                    const detail = seatDetailsByLabel.get(seat.id);
                    const isConfirmed = detail?.status === 'CONFIRMED' && detail.bookingSeatId;
                    const isHeld = detail?.status === 'HELD';
                    // 予約済みの席は、交換できないとき（ゲスト・締め切り後など）も先約ありとして見せる
                    const isTaken = isHeld || occupied.has(seat.id);
                    const isSelected = selectedSeats.some((item) => item.seat.id === seat.id);
                    const isBuyoutPending = pendingBuyoutSeatIds.has(seat.id);
                    const isBuyoutBlocked = blockedBuyoutSeatIds.has(seat.id);
                    const isBuyoutable =
                      isConfirmed && isAuthenticated && !isBuyoutPending && !isBuyoutBlocked && urgency?.kind !== 'cutoff';
                    const isBuyoutTarget = buyoutTargetSeatId === seat.id;

                    const isLocked = isTaken && !isBuyoutable && !isBuyoutPending;
                    const classes = [
                      s.seat,
                      isLocked ? s.seatTaken : '',
                      isSelected ? s.seatSelected : '',
                      isBuyoutable ? s.seatMoveable : '',
                      isBuyoutPending ? s.seatMovePending : '',
                      isBuyoutTarget ? s.seatMoveTarget : '',
                      seat.isPremium ? s.seatPremium : '',
                      seat.isAccessible ? s.seatAccessible : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        className={classes}
                        disabled={isLocked}
                        onClick={() => props.onSeatClick(seat)}
                        aria-label={`${seat.row}列 ${seat.number}番${isLocked ? ' 先約あり' : ''}${isBuyoutable ? ' 交換可' : ''}${isBuyoutPending ? ' 交換待ち' : ''}${seat.isPremium ? ' プレミアム席' : ''}${seat.isAccessible ? ' 車椅子席' : ''}`}
                        aria-pressed={isSelected || isBuyoutTarget}
                      >
                        {seat.number}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {buyoutTargetSeatId && !pendingBuyoutSeatIds.has(buyoutTargetSeatId) && (
        <div className={s.seatMovePanel}>
          <div className={s.seatMovePanelTitle}>座席交換リクエスト</div>
          <p className={s.seatMovePanelText}>
            座席 <strong>{buyoutTargetSeatId}</strong> への交換を依頼します。席の交換ではなく
            <strong>買い取り（交換）</strong>です。拒否または承諾時に、同じ上映回の他の PENDING リクエストは
            <strong>連鎖キャンセル</strong>されます。
          </p>
          <div className={s.seatMovePanelFees}>
            <span>リクエスト料: {formatYen(seatMoveFee)}</span>
            <span>（決済時に請求）</span>
          </div>
          <div className={s.seatMovePanelActions}>
            <button type="button" className={shared.btn} onClick={props.onClearBuyoutTarget}>
              キャンセル
            </button>
            <button
              type="button"
              className={`${shared.btn} ${shared.btnSolid}`}
              disabled={props.isSendingBuyout}
              onClick={props.onSendBuyout}
            >
              {props.isSendingBuyout ? '送信中…' : '交換リクエストを送る'}
            </button>
          </div>
        </div>
      )}

      {activeBuyouts.length > 0 && (
        <div className={s.pendingMoveList}>
          <div className={s.pendingMoveTitle}>交換リクエスト</div>
          {activeBuyouts.map((req) => (
            <div key={req.requestId || req.seatId} className={s.pendingMoveRow}>
              <span>
                座席 <strong>{req.seatLabel}</strong> — {req.status === 'APPROVED' ? '承認済み' : '承認待ち'}（
                {formatYen(seatMoveFee)}）
              </span>
              {req.status === 'PENDING' && (
                <button type="button" className={s.pendingMoveRemove} onClick={() => props.onCancelBuyout(req.requestId)}>
                  取り消す
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className={s.selectionInfo}>
        <div className={s.selectionSummaryTitle}>選択状況</div>
        <div className={s.selectionSummaryGrid}>
          <div className={s.selectionSummaryItem}>
            <span className={s.selectionSummaryLabel}>空席（確定）</span>
            <strong className={s.selectionSummaryValue}>
              {selectedSeats.length} 席
              <span className={s.selectionSummaryLimit}> / {MAX_SEATS_PER_BOOKING}</span>
            </strong>
            {selectedSeats.length > 0 && (
              <span className={s.selectionSummaryDetail}>{selectedSeats.map((item) => item.seat.id).join(' · ')}</span>
            )}
          </div>
          {pendingBuyouts.length > 0 && (
            <div className={s.selectionSummaryItem}>
              <span className={s.selectionSummaryLabel}>交換・承認待ち</span>
              <strong className={s.selectionSummaryValue}>{pendingBuyouts.length} 件</strong>
              <span className={s.selectionSummaryDetail}>{pendingBuyouts.map((item) => item.seatLabel).join(' · ')}</span>
            </div>
          )}
          {approvedBuyouts.length > 0 && (
            <div className={s.selectionSummaryItem}>
              <span className={s.selectionSummaryLabel}>交換・承認済み</span>
              <strong className={s.selectionSummaryValue}>{approvedBuyouts.length} 席</strong>
              <span className={s.selectionSummaryDetail}>{approvedBuyouts.map((item) => item.seatLabel).join(' · ')}</span>
            </div>
          )}
        </div>
      </div>

      <div className={s.actions}>
        <button type="button" className={shared.btn} onClick={props.onBack}>
          上映回を変更
        </button>
        <button type="button" className={`${shared.btn} ${shared.btnSolid}`} disabled={!props.canProceed} onClick={props.onNext}>
          券種選択へ
        </button>
      </div>
    </div>
  );
}
