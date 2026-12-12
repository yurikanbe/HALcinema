import QRCode from 'qrcode';

/** QR の黒いマスを1本の path にする */
function qrPath(value: string): { size: number; d: string } {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  let d = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules.get(r, c)) d += `M${c} ${r}h1v1h-1z`;
    }
  }
  return { size, d };
}

/** 入場用 QR コード（value は予約ごとの署名つき文字列） */
export default function TicketQr({ value, className }: { value: string; className?: string }) {
  const { size, d } = qrPath(value);
  const quiet = 2;
  return (
    <svg
      className={className}
      viewBox={`${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="入場用QRコード"
    >
      <rect x={-quiet} y={-quiet} width={size + quiet * 2} height={size + quiet * 2} fill="white" />
      <path d={d} fill="#0a1633" />
    </svg>
  );
}
