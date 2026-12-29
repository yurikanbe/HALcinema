import { prisma } from '@/lib/prisma';
import { enqueueMails, kickMailQueue } from '@/lib/mail/queue';
import { formatJstFullDate, formatJstIsoDate, formatJstMonthDay, formatJstTime } from '@/lib/jstDate';
import { THEATER_ID_BY_NAME } from '@/lib/booking/pricing';
import { buildReserveUrl } from '@/lib/booking/reserveData';
import { FORMAT_LABEL } from '@/lib/booking/screeningService';

/** 上映回ごとの空席数（期限切れの仮押さえは空席として数える） */
export async function countAvailableSeats(screeningIds: bigint[], now: Date = new Date()): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (screeningIds.length === 0) return result;
  const screenings = await prisma.screening.findMany({
    where: { id: { in: screeningIds } },
    select: { id: true, screenId: true },
  });
  const screenIds = [...new Set(screenings.map((screening) => screening.screenId))];
  const [seatCounts, lockCounts] = await Promise.all([
    prisma.seat.groupBy({ by: ['screenId'], where: { screenId: { in: screenIds } }, _count: { _all: true } }),
    prisma.screeningSeatLock.groupBy({
      by: ['screeningId'],
      where: {
        screeningId: { in: screeningIds },
        NOT: { status: 'HELD', expiresAt: { lt: now } },
      },
      _count: { _all: true },
    }),
  ]);
  const seatsByScreen = new Map(seatCounts.map((row) => [row.screenId.toString(), row._count._all]));
  const locksByScreening = new Map(lockCounts.map((row) => [row.screeningId.toString(), row._count._all]));
  for (const screening of screenings) {
    const total = seatsByScreen.get(screening.screenId.toString()) ?? 0;
    const taken = locksByScreening.get(screening.id.toString()) ?? 0;
    result.set(screening.id.toString(), Math.max(0, total - taken));
  }
  return result;
}

// 空き待ちの操作の結果
export type WaitlistResult = { ok: true } | { ok: false; error: string };

/** 空き待ちに登録する（満席の上映回だけ。前に知らせ済みなら登録し直す） */
export async function joinWaitlist(userId: string, screeningId: bigint, now: Date = new Date()): Promise<WaitlistResult> {
  const screening = await prisma.screening.findUnique({ where: { id: screeningId }, select: { status: true, startTime: true } });
  if (!screening || screening.status !== 'SCHEDULED' || screening.startTime <= now) {
    return { ok: false, error: 'この上映回は空き待ちに登録できません' };
  }
  const available = (await countAvailableSeats([screeningId], now)).get(screeningId.toString()) ?? 0;
  if (available > 0) return { ok: false, error: '空席があります。そのままご予約いただけます' };

  await prisma.screeningWaitlist.upsert({
    where: { screeningId_userId: { screeningId, userId } },
    create: { screeningId, userId },
    update: { notifiedAt: null, createdAt: now },
  });
  return { ok: true };
}

/** 空き待ちを取り消す */
export async function leaveWaitlist(userId: string, screeningId: bigint): Promise<void> {
  await prisma.screeningWaitlist.deleteMany({ where: { screeningId, userId } });
}

/** 会員が空き待ち中の上映回の ID */
export async function waitingScreeningIds(userId: string, screeningIds: bigint[]): Promise<Set<string>> {
  if (screeningIds.length === 0) return new Set();
  const rows = await prisma.screeningWaitlist.findMany({
    where: { userId, notifiedAt: null, screeningId: { in: screeningIds } },
    select: { screeningId: true },
  });
  return new Set(rows.map((row) => row.screeningId.toString()));
}

export interface WaitlistMailData {
  recipientName: string;
  movieTitle: string;
  startTime: Date;
  place: string;
}

/** 空席のお知らせメールの件名と本文を作る */
export function buildWaitlistMail(data: WaitlistMailData, reserveUrl: string | null) {
  const lines = [
    `${data.recipientName} 様`,
    '',
    '空き待ちに登録いただいた上映回に、空席が出ました。',
    '',
    `作品:     ${data.movieTitle}`,
    `日時:     ${formatJstFullDate(data.startTime)} ${formatJstTime(data.startTime)} 開始`,
    `劇場:     ${data.place}`,
    '',
    '空席は先着順です。ご希望の場合はお早めにご予約ください。',
    ...(reserveUrl ? [reserveUrl] : []),
    '',
    '※このメールは送信専用です。お心当たりのない場合は破棄してください。',
    '',
    'HAL CINEMA',
  ];
  return { subject: `【HAL CINEMA】空席が出ました（${data.movieTitle}）`, text: lines.join('\n') };
}

/** 空席が出た上映回の空き待ちの会員に知らせる（kick: false ならメールは積むだけで送り始めない） */
export async function notifyWaitlist(params: { now?: Date; baseUrl?: string | null; kick?: boolean } = {}): Promise<number> {
  const now = params.now ?? new Date();
  // 空き待ちのいる上映回を、上映が近い順にすべて確かめる
  const waiting = await prisma.screening.findMany({
    where: { status: 'SCHEDULED', startTime: { gt: now }, waitlistEntries: { some: { notifiedAt: null } } },
    select: { id: true },
    orderBy: { startTime: 'asc' },
  });
  if (waiting.length === 0) return 0;

  const waitingIds = waiting.map((row) => row.id);
  const available = await countAvailableSeats(waitingIds, now);
  const openIds = waitingIds.filter((id) => (available.get(id.toString()) ?? 0) > 0);
  let notified = 0;
  let mailed = 0;

  for (const screeningId of openIds) {
    const screening = await prisma.screening.findUnique({
      where: { id: screeningId },
      include: { movie: true, screen: { include: { theater: true } } },
    });
    if (!screening) continue;
    const entries = await prisma.screeningWaitlist.findMany({
      where: { screeningId, notifiedAt: null },
      include: { user: { select: { id: true, name: true, email: true, notificationSetting: { select: { emailEnabled: true } } } } },
      orderBy: { createdAt: 'asc' },
    });

    const theaterName = screening.screen.theater?.name ?? '';
    const theaterId = THEATER_ID_BY_NAME[theaterName];
    const reservePath = theaterId
      ? buildReserveUrl({
          movieId: screening.movie.slug,
          theaterId,
          screen: `Screen ${screening.screen.screenNumber}`,
          time: formatJstTime(screening.startTime),
          date: formatJstIsoDate(screening.startTime),
          format: FORMAT_LABEL[screening.format],
        })
      : `/reserve?movieId=${encodeURIComponent(screening.movie.slug)}`;
    const place = [theaterName, screening.screen.conceptName].filter(Boolean).join(' ');

    for (const entry of entries) {
      const wantsMail = entry.user.notificationSetting?.emailEnabled !== false;
      const mail = wantsMail
        ? buildWaitlistMail(
            { recipientName: entry.user.name, movieTitle: screening.movie.titleJa, startTime: screening.startTime, place },
            params.baseUrl ? `${params.baseUrl}${reservePath}` : null,
          )
        : null;
      // 同時に呼ばれても1回だけ知らせる（印・通知・メールの送信待ちはまとめて作り、失敗したらどれも残さない）
      try {
        const done = await prisma.$transaction(async (tx) => {
          const claimed = await tx.screeningWaitlist.updateMany({
            where: { id: entry.id, notifiedAt: null },
            data: { notifiedAt: now },
          });
          if (claimed.count === 0) return false;
          await tx.userNotification.create({
            data: {
              userId: entry.userId,
              kind: 'WAITLIST',
              title: '空席が出ました',
              body: `空き待ち中の「${screening.movie.titleJa}」${formatJstMonthDay(screening.startTime)} ${formatJstTime(screening.startTime)} の回に空席が出ました。空席は先着順です。`,
              href: reservePath,
            },
          });
          if (mail) {
            await enqueueMails(
              [{ to: entry.user.email, ...mail, category: 'waitlist', refId: screeningId.toString(), expiresAt: screening.startTime }],
              tx,
            );
          }
          return true;
        });
        if (!done) continue;
      } catch (error) {
        console.error('[waitlist] 空席のお知らせを作れませんでした', error);
        continue;
      }
      notified += 1;
      if (mail) mailed += 1;
    }
  }
  if (mailed > 0 && params.kick !== false) await kickMailQueue();
  return notified;
}
