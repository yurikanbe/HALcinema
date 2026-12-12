import { Bone, repeat } from '@/components/ui/Skeleton';
import s from './SeatMoveFlow.module.css';

/** 座席交換リクエスト（予約の概要・届いたリクエスト）の骨組み */
export default function SeatMoveFlowSkeleton() {
  return (
    <div className={s.flow} aria-hidden="true">
      <div className={s.summary}>
        <Bone w="46%" h={20} />
        <Bone w="38%" h={12} style={{ marginTop: 8 }} />
        <Bone w={120} h={14} style={{ marginTop: 14 }} />
      </div>
      <h2 className={s.listTitle}>届いたリクエスト</h2>
      <ul className={s.requestList}>
        {repeat(2, (i) => (
          <li key={i} className={s.request}>
            <div className={s.requestMain}>
              <Bone w={84} h={56} r={10} />
              <div className={s.requestBody}>
                <Bone w="60%" h={14} />
                <Bone w="30%" h={11} style={{ marginTop: 8 }} />
              </div>
              <div className={s.requestActions}>
                <Bone w={96} h={40} r={2} />
                <Bone w={96} h={40} r={2} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
