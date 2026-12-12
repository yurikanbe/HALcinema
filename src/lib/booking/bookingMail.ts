import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';
import { formatJstFullDate, formatJstTime } from '@/lib/jstDate';

// メールに載せる予約の内容
export interface BookingMailData {
  bookingNumber: string;
  recipientName: string | null;
  movieTitle: string;
  theaterName: string | null;
  screenName: string;
  startTime: Date;
  seats: { label: string; ticketName: string; price: number }[];
  totalAmount: number;
  isGuest: boolean;
}

/** 予約確定メールの件名と本文を作る */
export function buildBookingConfirmationMail(data: BookingMailData, baseUrl: string | null) {
  /** 金額を「1,800円」にする */
  const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
  const seatLines = data.seats.map((seat) => `  ${seat.label}  ${seat.ticketName}  ${yen(seat.price)}`);
  const howToCheck = data.isGuest
    ? '予約の確認・変更は、マイページの「ゲスト予約の確認」に予約番号とメールアドレスを入力してください。'
    : '予約の確認・変更は、マイページの「予約履歴」からできます。';
  const lines = [
    `${data.recipientName ?? 'お客様'} 様`,
    '',
    'HAL CINEMA をご利用いただきありがとうございます。',
    '以下の内容でご予約が確定しました。',
    '',
    `予約番号: ${data.bookingNumber}`,
    `作品:     ${data.movieTitle}`,
    `日時:     ${formatJstFullDate(data.startTime)} ${formatJstTime(data.startTime)} 開始`,
    `劇場:     ${[data.theaterName, data.screenName].filter(Boolean).join(' ')}`,
    '座席:',
    ...seatLines,
    `合計:     ${yen(data.totalAmount)}`,
    '',
    '当日は受付で予約番号をお伝えください。',
    howToCheck,
    ...(baseUrl ? [`${baseUrl}/mypage`] : []),
    '',
    '※このメールは送信専用です。お心当たりのない場合は破棄してください。',
    '',
    'HAL CINEMA',
  ];
  return { subject: `【HAL CINEMA】ご予約確定のお知らせ（${data.bookingNumber}）`, text: lines.join('\n') };
}

/** 決済が済んだ予約の確定メールを送る（失敗しても予約には影響させない） */
export async function sendBookingConfirmation(bookingId: bigint, baseUrl: string | null): Promise<void> {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: { select: { email: true, name: true } },
        bookingSeats: { include: { seat: true, ticketType: true }, orderBy: { seatId: 'asc' } },
        screening: { include: { movie: true, screen: { include: { theater: true } } } },
      },
    });
    const to = booking?.user?.email ?? booking?.guestEmail;
    if (!booking || !to) return;

    const { subject, text } = buildBookingConfirmationMail(
      {
        bookingNumber: booking.bookingNumber,
        recipientName: booking.user?.name ?? booking.guestName,
        movieTitle: booking.screening.movie.titleJa,
        theaterName: booking.screening.screen.theater?.name ?? null,
        screenName: booking.screening.screen.conceptName,
        startTime: booking.screening.startTime,
        seats: booking.bookingSeats.map((bs) => ({
          label: `${bs.seat.rowLabel}-${bs.seat.seatNumber}`,
          ticketName: bs.ticketType.nameJa,
          price: bs.unitPrice,
        })),
        totalAmount: booking.totalAmount,
        isGuest: !booking.userId,
      },
      baseUrl,
    );
    await sendMail({ to, subject, text });
  } catch (error) {
    console.error('[booking-mail] 予約確定メールを送れませんでした', error);
  }
}
