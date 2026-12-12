import QRCode from 'qrcode';
import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';
import { formatJstFullDate, formatJstTime } from '@/lib/jstDate';
import { buildBookingIcs, bookingIcsFileName } from '@/lib/booking/calendar';
import { buildTicketCode } from '@/lib/booking/ticketCode';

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

// HTML 本文で QR 画像を指す名前
export const TICKET_QR_CID = 'ticket-qr';

/** 金額を「1,800円」にする */
function yen(n: number): string {
  return `${n.toLocaleString('ja-JP')}円`;
}

/** HTML に入れる文字を逃がす */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** 予約確定メールの件名と本文（テキスト・HTML）を作る */
export function buildBookingConfirmationMail(data: BookingMailData, baseUrl: string | null) {
  const when = `${formatJstFullDate(data.startTime)} ${formatJstTime(data.startTime)} 開始`;
  const where = [data.theaterName, data.screenName].filter(Boolean).join(' ');
  const seatLines = data.seats.map((seat) => `  ${seat.label}  ${seat.ticketName}  ${yen(seat.price)}`);
  const howToCheck = data.isGuest
    ? '予約の確認・変更は、マイページの「ゲスト予約の確認」に予約番号とメールアドレスを入力してください。'
    : '予約の確認・変更は、マイページの「予約履歴」からできます。';
  const entryNote = '当日は、このメールの入場用 QR コードを入口でご提示ください。';
  const calendarNote = '添付の .ics ファイルを開くと、カレンダーに予定を追加できます。';
  const lines = [
    `${data.recipientName ?? 'お客様'} 様`,
    '',
    'HAL CINEMA をご利用いただきありがとうございます。',
    '以下の内容でご予約が確定しました。',
    '',
    `予約番号: ${data.bookingNumber}`,
    `作品:     ${data.movieTitle}`,
    `日時:     ${when}`,
    `劇場:     ${where}`,
    '座席:',
    ...seatLines,
    `合計:     ${yen(data.totalAmount)}`,
    '',
    entryNote,
    calendarNote,
    howToCheck,
    ...(baseUrl ? [`${baseUrl}/mypage`] : []),
    '',
    '※このメールは送信専用です。お心当たりのない場合は破棄してください。',
    '',
    'HAL CINEMA',
  ];

  /** HTML の表の1行 */
  const row = (label: string, value: string) =>
    `<tr><th style="text-align:left;padding:4px 12px 4px 0;color:#667;font-weight:normal;white-space:nowrap;vertical-align:top">${label}</th><td style="padding:4px 0">${value}</td></tr>`;
  const seatHtml = data.seats
    .map((seat) => `${escapeHtml(seat.label)}　${escapeHtml(seat.ticketName)}　${yen(seat.price)}`)
    .join('<br>');
  const html = `<!DOCTYPE html>
<html lang="ja"><body style="margin:0;padding:24px;background:#f4f5f8;font-family:sans-serif;color:#0a1633">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
<p style="margin:0 0 16px">${escapeHtml(data.recipientName ?? 'お客様')} 様</p>
<p style="margin:0 0 20px;line-height:1.7">HAL CINEMA をご利用いただきありがとうございます。<br>以下の内容でご予約が確定しました。</p>
<div style="text-align:center;padding:16px;border:1px solid #e3e5ec;border-radius:10px;margin-bottom:20px">
<div style="font-size:11px;letter-spacing:0.2em;color:#667">入場用 QRコード</div>
<img src="cid:${TICKET_QR_CID}" width="180" height="180" alt="入場用QRコード" style="display:block;margin:10px auto">
<div style="font-size:14px;letter-spacing:0.12em">${escapeHtml(data.bookingNumber)}</div>
</div>
<table style="border-collapse:collapse;font-size:14px;line-height:1.6">
${row('作品', escapeHtml(data.movieTitle))}
${row('日時', escapeHtml(when))}
${row('劇場', escapeHtml(where))}
${row('座席', seatHtml)}
${row('合計', yen(data.totalAmount))}
</table>
<p style="margin:20px 0 0;font-size:13px;line-height:1.8">${escapeHtml(entryNote)}<br>${escapeHtml(calendarNote)}<br>${escapeHtml(howToCheck)}${
    baseUrl ? `<br><a href="${escapeHtml(`${baseUrl}/mypage`)}">${escapeHtml(`${baseUrl}/mypage`)}</a>` : ''
  }</p>
<p style="margin:20px 0 0;font-size:12px;color:#889">※このメールは送信専用です。お心当たりのない場合は破棄してください。</p>
</div>
</body></html>`;

  return { subject: `【HAL CINEMA】ご予約確定のお知らせ（${data.bookingNumber}）`, text: lines.join('\n'), html };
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

    const theaterName = booking.screening.screen.theater?.name ?? null;
    const screenName = booking.screening.screen.conceptName;
    const seats = booking.bookingSeats.map((bs) => ({
      label: `${bs.seat.rowLabel}-${bs.seat.seatNumber}`,
      ticketName: bs.ticketType.nameJa,
      price: bs.unitPrice,
    }));
    const { subject, text, html } = buildBookingConfirmationMail(
      {
        bookingNumber: booking.bookingNumber,
        recipientName: booking.user?.name ?? booking.guestName,
        movieTitle: booking.screening.movie.titleJa,
        theaterName,
        screenName,
        startTime: booking.screening.startTime,
        seats,
        totalAmount: booking.totalAmount,
        isGuest: !booking.userId,
      },
      baseUrl,
    );
    const qrPng = await QRCode.toBuffer(buildTicketCode(booking.bookingNumber), {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 360,
    });
    const ics = buildBookingIcs({
      bookingNumber: booking.bookingNumber,
      movieTitle: booking.screening.movie.titleJa,
      startTime: booking.screening.startTime,
      endTime: booking.screening.endTime,
      location: ['HAL CINEMA', theaterName, screenName].filter(Boolean).join(' '),
      seatLabels: seats.map((seat) => seat.label),
      url: baseUrl && booking.userId ? `${baseUrl}/mypage/history/${booking.id}/ticket` : null,
    });
    await sendMail({
      to,
      subject,
      text,
      html,
      attachments: [
        { filename: 'ticket-qr.png', content: qrPng, contentType: 'image/png', cid: TICKET_QR_CID },
        { filename: bookingIcsFileName(booking.bookingNumber), content: ics, contentType: 'text/calendar; charset=utf-8' },
      ],
    });
  } catch (error) {
    console.error('[booking-mail] 予約確定メールを送れませんでした', error);
  }
}
