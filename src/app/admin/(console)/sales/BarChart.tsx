/**
 * 売上の棒グラフ（横軸＝日付、縦軸＝売上（円））。グラフのライブラリは使わず SVG で描く。
 * 棒の本数が多いときは、ラベルを間引く。
 */
const W = 760;
const H = 280;
const M = { top: 12, right: 12, bottom: 34, left: 64 };

const yen = new Intl.NumberFormat('ja-JP');

/** 目盛りの上限をきれいな数にそろえる（1・2・5 × 10のべき乗） */
function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

export default function BarChart({ data, unit }: { data: { label: string; value: number }[]; unit: '日' | '週' }) {
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;
  const slot = innerW / data.length;
  const barW = Math.max(2, Math.min(36, slot * 0.7));
  const labelEvery = Math.max(1, Math.ceil(data.length / 12));
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${unit}別売上の棒グラフ`} style={{ width: '100%', height: 'auto', maxHeight: 320 }}>
      {ticks.map((t) => {
        const y = M.top + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y} y2={y} stroke="var(--adm-line-soft)" />
            <text x={M.left - 6} y={y + 4} textAnchor="end" fontSize="11" fill="var(--adm-muted)">
              {yen.format(t)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.value / max) * innerH;
        const x = M.left + slot * i + (slot - barW) / 2;
        return (
          <g key={`${d.label}-${i}`}>
            <rect x={x} y={M.top + innerH - h} width={barW} height={h} fill="var(--adm-blue)" rx="1">
              <title>{`${d.label}：${yen.format(d.value)}円`}</title>
            </rect>
            {i % labelEvery === 0 && (
              <text x={x + barW / 2} y={H - 14} textAnchor="middle" fontSize="11" fill="var(--adm-muted)">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
      <text x={M.left} y={H - 1} fontSize="10" fill="var(--adm-muted)">
        （円／{unit}）
      </text>
    </svg>
  );
}
