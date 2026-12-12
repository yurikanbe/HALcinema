'use client';

import shared from '@/styles/shared.module.css';
import { formatMinutesRemaining, type BuyoutRequest, type ScreeningUrgency } from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface BuyoutNoticeStepProps {
  themeClass: string;
  stepNumber: number;
  seatMoveFee: number;
  urgency: ScreeningUrgency | null;
  buyoutRequests: BuyoutRequest[];
  onCancelBuyout: (requestId: string) => void;
  onBack: () => void;
  onNext: () => void;
}

/** 交換リクエストがあるときの確認（連鎖キャンセル・期限・支払い） */
export default function BuyoutNoticeStep({
  themeClass,
  stepNumber,
  seatMoveFee,
  urgency,
  buyoutRequests,
  onCancelBuyout,
  onBack,
  onNext,
}: BuyoutNoticeStepProps) {
  return (
    <div className={`${s.panel} ${themeClass}`}>
      <div className={s.panelHead}>
        <div className={shared.sectionHint}>Step {stepNumber}</div>
        <h2 className={s.panelTitle}>座席交換リクエストの確認</h2>
        <p className={s.panelLead}>
          先約済みの席へ交換を依頼しています。料金確認の前に、連鎖キャンセルと期限についてご確認ください。
        </p>
      </div>

      <div className={s.buyoutNoticeBox} role="note">
        <p className={s.buyoutNoticeLead}>
          本リクエストは<strong>席の交換ではなく、座席の買い取り（交換依頼）</strong>です。
          先約者が承諾すると、その席があなたの仮予約に紐づき、お支払い完了で確定します。
        </p>
        <ul className={s.buyoutNoticeList}>
          <li>
            <strong>拒否された場合:</strong> 同じ上映回の他の交換リクエスト（PENDING）も<strong>連鎖でキャンセル</strong>され、
            <strong>お支払い済みの予約全体が全額返金</strong>されます。
          </li>
          <li>
            <strong>承諾された場合:</strong> 承認された席以外の PENDING も<strong>連鎖でキャンセル</strong>されます（1 席のみ取得）。
          </li>
          <li>
            <strong>有効期限:</strong> 上映の<strong>30 分前まで</strong>（以降は送信・承認不可）。
          </li>
          <li>
            <strong>お支払い:</strong> 空席・承認待ち交換席のチケット代と交換リクエスト料を<strong>まとめて決済</strong>します。
            承認待ち席はチケット代も前払いとなります。
          </li>
        </ul>
      </div>

      {urgency?.kind === 'unlikely' && (
        <div className={s.buyoutUrgencyWarn} role="alert">
          上映まで残り約 {formatMinutesRemaining(urgency.minutesUntil)} です。
          先約者の承認が間に合わない可能性が<strong>高い</strong>ため、空席の選択もご検討ください。
        </div>
      )}

      {urgency?.kind === 'cutoff' && (
        <div className={s.buyoutUrgencyWarn} role="alert">
          上映 30 分前を過ぎているため、交換リクエストの承認はできません。
        </div>
      )}

      {urgency && urgency.kind !== 'started' && (
        <div className={s.buyoutDemoTimer}>
          <span className={s.buyoutDemoTimerLabel}>お支払いの目安</span>
          <strong className={s.buyoutDemoTimerValue}>上映開始まで 約 {formatMinutesRemaining(urgency.minutesUntil)}</strong>
        </div>
      )}

      <div className={s.pendingMoveList}>
        <div className={s.pendingMoveTitle}>送信済みの交換リクエスト</div>
        {buyoutRequests.map((req) => (
          <div key={req.requestId || req.seatId} className={s.pendingMoveRow}>
            <span>
              座席 <strong>{req.seatId}</strong> — 承認待ち（チケット代＋¥{seatMoveFee}）
            </span>
            <button type="button" className={s.pendingMoveRemove} onClick={() => onCancelBuyout(req.requestId)}>
              取り消す
            </button>
          </div>
        ))}
      </div>

      <div className={s.actions}>
        <button type="button" className={shared.btn} onClick={onBack}>
          券種に戻る
        </button>
        <button type="button" className={`${shared.btn} ${shared.btnSolid}`} onClick={onNext}>
          理解した — 料金確認へ
        </button>
      </div>
    </div>
  );
}
