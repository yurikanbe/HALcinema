import type { TicketQrData } from '@/lib/booking/ticketQr';

/** 入場用 QR コード（図形はサーバーで作ったものを受け取る） */
export default function TicketQr({ qr, className }: { qr: TicketQrData; className?: string }) {
  const { size, d } = qr;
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
