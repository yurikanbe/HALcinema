import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';
import { formatJstFullDate, formatJstTime } from '@/lib/jstDate';

// メールに載せる注文の内容
export interface ConcessionOrderMailData {
  pickupCode: string;
  recipientName: string | null;
  orderedAt: Date;
  counterName: string;
  counterLocation: string;
  movieTitle: string | null;
  screeningStart: Date | null;
  items: { name: string; optionLabel: string | null; quantity: number; unitPrice: number }[];
  totalAmount: number;
}

/** 館内フード注文完了メールの件名と本文を作る */
export function buildConcessionOrderMail(data: ConcessionOrderMailData, baseUrl: string | null) {
  /** 金額を「1,800円」にする */
  const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
  const itemLines = data.items.flatMap((item) => [
    `  ${item.name} ×${item.quantity}  ${yen(item.unitPrice * item.quantity)}`,
    ...(item.optionLabel ? [`    （${item.optionLabel}）`] : []),
  ]);
  const screeningLine =
    data.movieTitle && data.screeningStart
      ? [`ご予約の上映: ${data.movieTitle}（${formatJstFullDate(data.screeningStart)} ${formatJstTime(data.screeningStart)} 開始）`]
      : [];
  const lines = [
    `${data.recipientName ?? 'お客様'} 様`,
    '',
    'HAL CINEMA をご利用いただきありがとうございます。',
    '以下の内容で館内フードのご注文を承りました。',
    '',
    `受け取り番号: ${data.pickupCode}`,
    `受け取り場所: ${data.counterName}（${data.counterLocation}）`,
    `ご注文日時:   ${formatJstFullDate(data.orderedAt)} ${formatJstTime(data.orderedAt)}`,
    ...screeningLine,
    '',
    'ご注文内容:',
    ...itemLines,
    `合計:         ${yen(data.totalAmount)}`,
    '',
    '受取カウンターで受け取り番号をお伝えください。',
    '注文履歴はマイページの「フード注文履歴」からご確認いただけます。',
    ...(baseUrl ? [`${baseUrl}/mypage/orders`] : []),
    '',
    '※このメールは送信専用です。お心当たりのない場合は破棄してください。',
    '',
    'HAL CINEMA',
  ];
  return { subject: `【HAL CINEMA】館内フードご注文完了のお知らせ（${data.pickupCode}）`, text: lines.join('\n') };
}

/** 館内フードの注文完了メールを送る（失敗しても注文には影響させない） */
export async function sendConcessionOrderConfirmation(orderId: bigint, baseUrl: string | null): Promise<void> {
  try {
    const order = await prisma.concessionOrder.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { email: true, name: true } },
        pickupCounter: { select: { name: true, locationLabel: true } },
        booking: { select: { screening: { select: { startTime: true, movie: { select: { titleJa: true } } } } } },
        items: { include: { product: { select: { nameJa: true } } }, orderBy: { id: 'asc' } },
      },
    });
    if (!order?.user.email) return;

    const { subject, text } = buildConcessionOrderMail(
      {
        pickupCode: order.pickupCode,
        recipientName: order.user.name,
        orderedAt: order.createdAt,
        counterName: order.pickupCounter.name,
        counterLocation: order.pickupCounter.locationLabel,
        movieTitle: order.booking?.screening.movie.titleJa ?? null,
        screeningStart: order.booking?.screening.startTime ?? null,
        items: order.items.map((item) => ({
          name: item.product.nameJa,
          optionLabel: item.optionLabel,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        totalAmount: order.totalAmount,
      },
      baseUrl,
    );
    await sendMail({ to: order.user.email, subject, text });
  } catch (error) {
    console.error('[concession-mail] 注文完了メールを送れませんでした', error);
  }
}
