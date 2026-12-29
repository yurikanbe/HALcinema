import { prisma } from '@/lib/prisma';
import { enqueueMails, kickMailQueue } from '@/lib/mail/queue';
import { formatJstFullDate, formatJstMonthDay, formatJstTime, formatJstIsoDate } from '@/lib/jstDate';

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

// リマインドを送り始める時刻（日本時間・前日のこの時以降）
export const REMINDER_START_HOUR = 18;

/** リマインドを送ってよい時刻か（日本時間で前日の18時以降） */
export function isReminderTime(now: Date): boolean {
  return new Date(now.getTime() + JST_OFFSET_MS).getUTCHours() >= REMINDER_START_HOUR;
}

/** 明日（日本時間）の0時から24時までの範囲 */
export function reminderWindow(now: Date): { gte: Date; lt: Date } {
  const today = new Date(`${formatJstIsoDate(now)}T00:00:00+09:00`);
  return { gte: new Date(today.getTime() + DAY_MS), lt: new Date(today.getTime() + DAY_MS * 2) };
}

// リマインドの対象にする予約（確定・決済済みで、上映が明日）
function targetWhere(now: Date) {
  return {
    status: 'CONFIRMED' as const,
    paymentStatus: 'COMPLETED' as const,
    screening: { status: 'SCHEDULED' as const, startTime: reminderWindow(now) },
  };
}

// 前日のお知らせを受け取る会員（設定がまだない会員は受け取る）
const REMIND_ON = {
  OR: [{ notificationSetting: null }, { notificationSetting: { bookingRemindNotify: true } }],
};

// メールでも受け取る会員
const REMIND_MAIL_ON = {
  OR: [
    { notificationSetting: null },
    { notificationSetting: { bookingRemindNotify: true, emailEnabled: true } },
  ],
};

// 文面に使う予約の内容
const bookingInclude = {
  user: { select: { email: true, name: true } },
  bookingSeats: { include: { seat: true }, orderBy: { seatId: 'asc' as const } },
  screening: { include: { movie: true, screen: { include: { theater: true } } } },
};

export interface ReminderMailData {
  recipientName: string | null;
  bookingNumber: string;
  movieTitle: string;
  startTime: Date;
  place: string;
  seatLabels: string[];
  isGuest: boolean;
}

/** 前日リマインドメールの件名と本文を作る */
export function buildReminderMail(data: ReminderMailData, ticketUrl: string | null) {
  const lines = [
    `${data.recipientName ?? 'お客様'} 様`,
    '',
    'HAL CINEMA をご予約いただきありがとうございます。',
    'ご予約の上映は明日です。',
    '',
    `予約番号: ${data.bookingNumber}`,
    `作品:     ${data.movieTitle}`,
    `日時:     ${formatJstFullDate(data.startTime)} ${formatJstTime(data.startTime)} 開始`,
    `劇場:     ${data.place}`,
    `座席:     ${data.seatLabels.join(' ')}`,
    '',
    '当日は入場用 QR コードを入口でご提示ください。',
    data.isGuest
      ? 'QR コードは予約確定メールに載っています。'
      : 'QR コードはマイページの電子チケットから表示できます。',
    ...(ticketUrl ? [ticketUrl] : []),
    '',
    '※このメールは送信専用です。お心当たりのない場合は破棄してください。',
    '',
    'HAL CINEMA',
  ];
  return { subject: `【HAL CINEMA】明日のご予約のお知らせ（${data.movieTitle}）`, text: lines.join('\n') };
}

/** 前日のアプリ内通知を作る（userId を渡すとその会員だけ） */
export async function createReminderNotifications(params: { now?: Date; userId?: string } = {}): Promise<number> {
  const now = params.now ?? new Date();
  if (!isReminderTime(now)) return 0;
  const bookings = await prisma.booking.findMany({
    where: {
      ...targetWhere(now),
      reminderNotifiedAt: null,
      ...(params.userId ? { userId: params.userId, user: REMIND_ON } : { userId: { not: null }, user: REMIND_ON }),
    },
    include: bookingInclude,
    take: 200,
  });

  let created = 0;
  for (const booking of bookings) {
    if (!booking.userId) continue;
    const seats = booking.bookingSeats.map((bs) => `${bs.seat.rowLabel}${bs.seat.seatNumber}`).join(' ');
    const start = booking.screening.startTime;
    const userId = booking.userId;
    try {
      const done = await prisma.$transaction(async (tx) => {
        // 同時に呼ばれても1回だけ通知する
        const claimed = await tx.booking.updateMany({
          where: { id: booking.id, reminderNotifiedAt: null },
          data: { reminderNotifiedAt: now },
        });
        if (claimed.count === 0) return false;
        await tx.userNotification.create({
          data: {
            userId,
            bookingId: booking.id,
            kind: 'REMINDER',
            title: '明日は上映日です',
            body: `「${booking.screening.movie.titleJa}」${formatJstMonthDay(start)} ${formatJstTime(start)} 開始・座席 ${seats}。入場用 QR コードは電子チケットから表示できます。`,
            href: `/mypage/history/${booking.id}/ticket`,
          },
        });
        return true;
      });
      if (done) created += 1;
    } catch (error) {
      console.error('[reminder] 前日のお知らせを作れませんでした', error);
    }
  }
  return created;
}

/** 前日のリマインドメールを送信待ちに積み、積んだ件数を返す（会員は設定でオフにできる。ゲストには必ず送る。kick: false なら送り始めない） */
export async function sendReminderMails(params: { now?: Date; baseUrl?: string | null; kick?: boolean } = {}): Promise<number> {
  const now = params.now ?? new Date();
  if (!isReminderTime(now)) return 0;
  const baseUrl = params.baseUrl ?? null;
  const bookings = await prisma.booking.findMany({
    where: {
      ...targetWhere(now),
      reminderMailedAt: null,
      OR: [{ userId: null, guestEmail: { not: null } }, { user: REMIND_MAIL_ON }],
    },
    include: bookingInclude,
    take: 200,
  });

  let queued = 0;
  for (const booking of bookings) {
    const to = booking.user?.email ?? booking.guestEmail;
    if (!to) continue;
    const { subject, text } = buildReminderMail(
      {
        recipientName: booking.user?.name ?? booking.guestName,
        bookingNumber: booking.bookingNumber,
        movieTitle: booking.screening.movie.titleJa,
        startTime: booking.screening.startTime,
        place: [booking.screening.screen.theater?.name, booking.screening.screen.conceptName].filter(Boolean).join(' '),
        seatLabels: booking.bookingSeats.map((bs) => `${bs.seat.rowLabel}-${bs.seat.seatNumber}`),
        isGuest: !booking.userId,
      },
      baseUrl && booking.userId ? `${baseUrl}/mypage/history/${booking.id}/ticket` : null,
    );
    try {
      // 送った印と送信待ちへの追加は同時に確定させる（同時に呼ばれても1回だけ積む。送るのは送信待ちが少しずつ）
      const done = await prisma.$transaction(async (tx) => {
        const claimed = await tx.booking.updateMany({ where: { id: booking.id, reminderMailedAt: null }, data: { reminderMailedAt: now } });
        if (claimed.count === 0) return false;
        await enqueueMails(
          [{ to, subject, text, category: 'reminder', refId: booking.id.toString(), label: booking.bookingNumber, expiresAt: booking.screening.startTime }],
          tx,
        );
        return true;
      });
      if (done) queued += 1;
    } catch (error) {
      console.error('[reminder] リマインドメールを送信待ちに積めませんでした', error);
    }
  }
  if (queued > 0 && params.kick !== false) await kickMailQueue();
  return queued;
}
