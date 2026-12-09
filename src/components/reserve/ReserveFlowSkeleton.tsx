import { Bone, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './ReserveFlow.module.css';

/** 上映回の一覧（時刻・形式・作品名・スクリーン・残席）の骨組み */
export function ShowListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className={s.showList} aria-hidden="true">
      {repeat(count, (i) => (
        <div key={i} className={s.showCard}>
          <div className={s.showCardTop}>
            <Bone w={56} h={22} />
            <Bone w={40} h={18} shape="pill" />
          </div>
          <Bone w={['58%', '44%', '66%', '52%'][i % 4]} h={16} style={{ margin: '10px 0 8px' }} />
          <div className={s.showCardMeta}>
            <Bone w={64} h={11} />
            <Bone w={56} h={11} />
            <Bone w={48} h={11} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** オンライン予約（ステップ表示＋上映回の選択）の骨組み */
export default function ReserveFlowSkeleton() {
  return (
    <div className={s.flow} aria-hidden="true">
      <div className={s.backRow}>
        <Bone w={72} h={14} />
      </div>
      <div className={s.stepper}>
        {['上映回', '座席', '券種'].map((label, i) => (
          <div key={label} className={s.stepperItem}>
            <div className={`${s.stepperDot}${i === 0 ? ` ${s.stepperDotActive}` : ''}`}>{i + 1}</div>
            <span className={`${s.stepperLabel}${i === 0 ? ` ${s.stepperLabelActive}` : ''}`}>{label}</span>
          </div>
        ))}
      </div>
      <div className={s.panel}>
        <div className={s.panelHead}>
          <div className={shared.sectionHint}>Step 1</div>
          <h2 className={s.panelTitle}>上映回を選択</h2>
          <p className={s.panelLead}>予約可能な上映回を読み込んでいます。</p>
        </div>
        <div className={s.dateTabs}>
          {repeat(4, (i) => (
            <Bone key={i} w={104} h={36} r={8} />
          ))}
        </div>
        <ShowListSkeleton />
      </div>
    </div>
  );
}
