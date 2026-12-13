/** 項目ごとの売上の横棒グラフ（SVG で描く） */
const W = 760;
const ROW = 30;
const BAR = 16;
const M = { top: 4, right: 110, bottom: 4, left: 210 };
/** ラベルに出す最大の文字数（長い作品名は省略し、全体はツールチップで出す） */
const LABEL_MAX = 15;

const yen = new Intl.NumberFormat('ja-JP');

/** 長いラベルを省略する */
function shorten(label: string): string {
  return label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1)}…` : label;
}

/** 左端を基準線にそろえ、右端だけ丸めた棒の形 */
function barPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h / 2);
  if (w <= 0) return '';
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}

/** 売上の横棒グラフ（多い順に並んだデータを受け取る） */
export default function HBarChart({
  data,
  label,
}: {
  data: { label: string; value: number; note?: string }[];
  /** グラフの説明（読み上げ用） */
  label: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const innerW = W - M.left - M.right;
  const H = M.top + M.bottom + data.length * ROW;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: '100%', height: 'auto' }}>
      <line x1={M.left} x2={M.left} y1={M.top} y2={H - M.bottom} stroke="var(--adm-line)" />
      {data.map((d, i) => {
        const y = M.top + i * ROW;
        const w = (d.value / max) * innerW;
        const tip = `${d.label}：${yen.format(d.value)}円${d.note ? `（${d.note}）` : ''}`;
        return (
          <g key={`${d.label}-${i}`}>
            <title>{tip}</title>
            {/* 行全体をホバーの対象にする */}
            <rect x={0} y={y} width={W} height={ROW} fill="transparent" />
            <text x={M.left - 8} y={y + ROW / 2 + 4} textAnchor="end" fontSize="12" fill="var(--adm-ink)">
              {shorten(d.label)}
            </text>
            <path d={barPath(M.left, y + (ROW - BAR) / 2, w, BAR)} fill="var(--adm-blue)" />
            <text x={M.left + w + 6} y={y + ROW / 2 + 4} fontSize="12" fill="var(--adm-muted)">
              {yen.format(d.value)}円
            </text>
          </g>
        );
      })}
    </svg>
  );
}
