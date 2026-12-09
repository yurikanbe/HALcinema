import { Bone, repeat } from '@/components/ui/Skeleton';
import styles from './schedules.module.css';

const ROWS = 32; // 9:00〜25:00 を30分刻み（page.tsx と同じ）
const ROW_PX = 24;

/** 上映枠の並び（曜日ごとの [開始の行, 長さの行]）。それらしく見えるよう固定の配置にしている */
const BLOCKS: [number, number][][] = [
  [[1, 5], [8, 4], [14, 5], [21, 5]],
  [[2, 4], [9, 5], [16, 4], [23, 5]],
  [[1, 5], [8, 5], [15, 4], [22, 4]],
  [[3, 4], [10, 5], [17, 5], [24, 4]],
  [[1, 4], [7, 5], [14, 5], [21, 6]],
  [[0, 5], [6, 4], [12, 5], [19, 4], [25, 5]],
  [[0, 5], [7, 5], [13, 4], [19, 5], [26, 4]],
];

/** 08 上映スケジュール一覧（週カレンダー）の骨組み。時刻の目盛りは本物と同じものを出す */
export default function ScheduleCalendarSk() {
  return (
    <div aria-hidden="true">
      <div className={styles.tabs}>
        {repeat(8, (i) => (
          <Bone key={i} w={72} h={34} r={3} />
        ))}
      </div>

      <div className={styles.weekBar}>
        <Bone w={92} h={38} r={2} />
        <Bone w={64} h={38} r={2} />
        <Bone w={92} h={38} r={2} />
        <Bone w={130} h={14} style={{ alignSelf: 'center' }} />
        <div className="adm-search" style={{ margin: 0 }}>
          <div className="adm-field">
            <span className="adm-label">日付を選ぶ</span>
            <Bone w={150} h={38} r={2} />
          </div>
          <div className="adm-field">
            <span className="adm-label">映画で絞り込み</span>
            <Bone w={180} h={38} r={2} />
          </div>
          <Bone w={64} h={38} r={2} />
        </div>
      </div>

      <div className={styles.calendar}>
        <div className={styles.headCell} style={{ borderLeft: 0 }} />
        {repeat(7, (i) => (
          <div key={i} className={styles.headCell}>
            <Bone w={58} h={12} style={{ margin: '2px auto' }} />
          </div>
        ))}

        <div className={styles.times}>
          {Array.from({ length: 17 }, (_, i) => (
            <span key={i} className={styles.timeLabel} style={{ top: i * 2 * ROW_PX }}>
              {9 + i}:00
            </span>
          ))}
        </div>

        {BLOCKS.map((blocks, day) => (
          <div key={day} className={styles.col}>
            {Array.from({ length: ROWS }, (_, r) => (
              <span key={r} className={`${styles.cell}${r % 2 === 0 ? ` ${styles.cellFull}` : ''}`} style={{ top: r * ROW_PX }} />
            ))}
            {blocks.map(([start, len]) => (
              <Bone
                key={start}
                r={3}
                style={{ position: 'absolute', left: 3, right: 3, top: start * ROW_PX + 1, height: len * ROW_PX - 2, width: 'auto', zIndex: 2 }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
