import QRCode from 'qrcode';

// 入場用 QR の図形（サーバーで作り、画面には結果だけを渡す）
export interface TicketQrData {
  /** 1辺のマスの数 */
  size: number;
  /** 黒いマスをまとめた SVG の path */
  d: string;
}

/** QR の文字列から、黒いマスを1本の path にした図形を作る */
export function buildTicketQr(value: string): TicketQrData {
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
