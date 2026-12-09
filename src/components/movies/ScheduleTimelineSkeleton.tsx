import { Bone, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import tl from './ScheduleTimeline.module.css';

const PX_HR = 100; // ScheduleTimeline と同じ（1時間 = 100px）
const TL_START = 10;
const TL_HOURS = 14;
const TRACK_W = TL_HOURS * PX_HR;

/** シアターごとのスクリーン数と、上映枠の並び（[開始の時間, 長さの時間]）。それらしく見える固定の配置 */
const THEATERS: { label: string; rows: [number, number][][] }[] = [
  {
    label: 'Starry',
    rows: [
      [[0.25, 2.1], [2.75, 2.3], [5.5, 2], [8, 2.4], [11, 2.2]],
      [[0.5, 2.3], [3.25, 2], [6, 2.3], [8.75, 2.1], [11.5, 2]],
      [[0.75, 2], [3.25, 2.4], [6.25, 2.1], [9, 2.3]],
    ],
  },
  {
    label: 'Abyss',
    rows: [
      [[0.25, 2.4], [3.25, 2.1], [6, 2.2], [8.75, 2.4], [11.75, 2]],
      [[1, 2.2], [3.75, 2.3], [6.75, 2], [9.5, 2.2]],
    ],
  },
  {
    label: 'Cyber',
    rows: [
      [[0.5, 2.1], [3, 2.2], [5.75, 2.4], [8.75, 2], [11.25, 2.3]],
      [[0.25, 2.3], [3.25, 2], [5.75, 2.2], [8.5, 2.3], [11.5, 2.1]],
      [[1.25, 2], [4, 2.3], [7, 2.1], [9.75, 2.4]],
    ],
  },
];

/** 上映スケジュール（日付の帯・タイムライン）の骨組み。時刻の目盛りとシアター名は本物と同じ */
export default function ScheduleTimelineSkeleton() {
  return (
    <div aria-hidden="true">
      <div className={shared.dateStrip}>
        {repeat(7, (i) => (
          <Bone key={i} w={64} h={78} r={12} />
        ))}
      </div>

      <div className={tl.schedTopbar}>
        <Bone w={180} h={20} />
        <div style={{ display: 'flex', gap: 8 }}>
          {[52, 64, 60, 60].map((w, i) => (
            <Bone key={i} w={w} h={29} shape="pill" />
          ))}
        </div>
      </div>

      <div className={tl.tlAxisSticky}>
        <div className={tl.tlInner}>
          <div className={tl.tlAxis}>
            <div className={tl.tlAxisCorner}>Time</div>
            <div className={tl.tlAxisHours}>
              {Array.from({ length: TL_HOURS }, (_, i) => (
                <div key={i} className={tl.tlAxisHour}>
                  {TL_START + i}:00
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={tl.tlWrap}>
        <div className={tl.tlInner}>
          <div className={tl.tlBody}>
            {THEATERS.map((theater) => (
              <div key={theater.label} className={`${tl.tlGroup} ${tl[`tlGroup${theater.label}`]}`}>
                <div className={`${tl.tlTheaterHead} ${tl[`tlTheaterHead${theater.label}`]}`}>
                  <div className={tl.tlTheaterHeadLabel}>
                    <span className={tl.tlTheaterHeadDot} />
                    {theater.label}
                  </div>
                  <div className={tl.tlTheaterHeadBar} style={{ width: TRACK_W }} />
                </div>
                {theater.rows.map((shows, si) => (
                  <div key={si} className={tl.tlRow}>
                    <div className={tl.tlRowLabel}>
                      <span className={tl.tlRowScreen}>Screen {si + 1}</span>
                    </div>
                    <div className={tl.tlRowTrack} style={{ width: TRACK_W }}>
                      {shows.map(([start, len]) => (
                        <Bone
                          key={start}
                          r={10}
                          style={{ position: 'absolute', top: 8, height: 60, left: start * PX_HR, width: len * PX_HR - 4 }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
