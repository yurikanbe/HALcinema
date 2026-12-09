import { Bone, BoneText, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './SeatMoveFlow.module.css';

/** 座席譲渡リクエスト（説明・予約の選択・届いたリクエスト）の骨組み。固定の見出しは本物と同じ */
export default function SeatMoveFlowSkeleton() {
  return (
    <div className={s.flow} aria-hidden="true">
      <div className={s.backRow}>
        <Bone w={72} h={14} />
      </div>
      <div className={s.introPanel}>
        <div className={shared.sectionHint}>Seat Transfer</div>
        <h2 className={s.introTitle}>届いた譲渡リクエスト</h2>
        <BoneText widths={['92%', '76%', '84%', '40%']} />
        <div className={s.noticeBox}>
          <div className={s.noticeTitle}>連鎖キャンセルについて</div>
          <BoneText widths={['96%', '68%']} fontSize={13} />
        </div>
      </div>
      <div className={s.bookingPicker}>
        <Bone w={120} h={13} />
        <Bone w="100%" h={44} r={8} />
      </div>
      <div className={s.summaryBar}>
        <div style={{ flex: 1 }}>
          <Bone w={80} h={10} />
          <Bone w="46%" h={20} style={{ margin: '8px 0' }} />
          <Bone w="62%" h={12} />
        </div>
      </div>
      <div className={s.panel}>
        <div className={s.panelHead}>
          <h3 className={s.panelTitle}>届いたリクエスト</h3>
          <Bone w="58%" h={12} />
        </div>
        <div className={s.requestList}>
          {repeat(2, (i) => (
            <div key={i} className={s.incomingCard}>
              <div className={s.incomingCardHead}>
                <Bone w={88} h={22} shape="pill" />
                <Bone w={64} h={22} shape="pill" />
              </div>
              <BoneText widths={['88%', '60%']} fontSize={14} />
              <div className={s.incomingActions}>
                <Bone w={96} h={40} r={2} />
                <Bone w={96} h={40} r={2} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
