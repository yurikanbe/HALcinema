import { Bone, repeat } from '@/components/ui/Skeleton';
import s from './NowShowingBoard.module.css';

/** 上映中ボードの骨組み（ポスター・作品名・日時・空席・予約ボタン） */
export default function NowShowingBoardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className={s.grid} aria-hidden="true">
      {repeat(count, (i) => (
        <article key={i} className={s.card}>
          <Bone w="100%" r={0} style={{ aspectRatio: '2 / 3' }} />
          <div className={s.body}>
            <Bone w={['72%', '58%', '84%'][i % 3]} h={20} />
            <Bone w="62%" h={12} />
            <Bone w="48%" h={12} />
            <Bone w="76%" h={12} />
            <Bone w={84} h={14} style={{ marginTop: 4 }} />
            <Bone w="100%" h={40} r={2} style={{ marginTop: 6 }} />
          </div>
        </article>
      ))}
    </div>
  );
}
