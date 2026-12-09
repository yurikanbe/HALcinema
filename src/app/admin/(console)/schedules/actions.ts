'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { formatDateTime } from '@/lib/admin/dates';
import { sendMail } from '@/lib/admin/mailer';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { ensureUpcomingScreenings } from '@/lib/screeningAutoFill';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import {
  addDays,
  currentBusinessDate,
  jstDateString,
  jstDateTime,
  jstTimeString,
  mondayOf,
  shortDate,
  weekdayOf,
} from './time';
import { validateScreening, type ScreeningInput } from './validation';

/** 入れ替えの余裕時間（前後15分）。この間隔を含めて重ならないこと */
const TURNOVER_MS = 15 * 60 * 1000;
/** まとめて登録できる日数の上限（誤入力で大量に登録しないため） */
const MAX_BULK_DAYS = 366;
/** 上映中止でメールを送れなかった予約のうち、一覧の W0039 に予約番号を出す件数（残りは件数だけ） */
const MAIL_FAILED_SHOWN = 10;

/** クライアントから届いた入力を、型・範囲の面で信用できる形にする */
function sanitize(input: ScreeningInput): ScreeningInput {
  /** 文字列以外を空文字にし、前後の空白を除く */
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const weekdays = Array.isArray(input?.weekdays)
    ? [...new Set(input.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [];
  return {
    movieId: str(input?.movieId),
    screenId: str(input?.screenId),
    date: str(input?.date),
    time: str(input?.time),
    bulk: input?.bulk === true,
    endDate: str(input?.endDate),
    weekdays,
  };
}

interface Range {
  date: string;
  start: Date;
  end: Date;
}

/** 同じスクリーンの他の枠（中止を除く）と、前後15分を含めて重なるものを返す */
async function findOverlaps(screenId: bigint, ranges: Range[], excludeId?: bigint) {
  if (ranges.length === 0) return [];
  const minStart = Math.min(...ranges.map((r) => r.start.getTime()));
  const maxEnd = Math.max(...ranges.map((r) => r.end.getTime()));
  const others = await prisma.screening.findMany({
    where: {
      screenId,
      status: { not: 'CANCELLED' },
      ...(excludeId ? { id: { not: excludeId } } : {}),
      startTime: { lt: new Date(maxEnd + TURNOVER_MS) },
      endTime: { gt: new Date(minStart - TURNOVER_MS) },
    },
    select: { startTime: true, endTime: true, movie: { select: { titleJa: true } } },
  });
  const hits: { range: Range; startTime: Date; title: string }[] = [];
  for (const range of ranges) {
    const other = others.find(
      (o) => o.startTime.getTime() < range.end.getTime() + TURNOVER_MS && o.endTime.getTime() > range.start.getTime() - TURNOVER_MS,
    );
    if (other) hits.push({ range, startTime: other.startTime, title: other.movie.titleJa });
  }
  return hits;
}

/** 映画・スクリーンが存在するか（スクリーンは稼働中のみ）を確認して返す */
async function loadTargets(input: ScreeningInput, allowSuspendedScreenId?: string) {
  const [movie, screen] = await Promise.all([
    /^\d+$/.test(input.movieId)
      ? prisma.movie.findUnique({ where: { id: BigInt(input.movieId) }, select: { id: true, durationMinutes: true, releaseDate: true } })
      : null,
    /^\d+$/.test(input.screenId)
      ? prisma.screen.findUnique({ where: { id: BigInt(input.screenId) }, select: { id: true, status: true } })
      : null,
  ]);
  const screenOk = !!screen && (screen.status === 'ACTIVE' || input.screenId === allowSuspendedScreenId);
  return { movie, screen: screenOk ? screen : null };
}

// 09 登録

/** 1件、または複数日にまとめて登録する。1件でも重なれば全件登録しない（E0034） */
export async function createScreenings(rawInput: ScreeningInput): Promise<ActionResult> {
  await requireAdminAction();
  const input = sanitize(rawInput);
  const { movie, screen } = await loadTargets(input);

  const errors: FieldErrors = validateScreening(input, {
    today: currentBusinessDate(),
    releaseDate: movie?.releaseDate ? movie.releaseDate.toISOString().slice(0, 10) : '',
    checkPast: true,
  });
  if (!errors.movieId && !movie) errors.movieId = msg('E0003', '映画');
  if (!errors.screenId && !screen) errors.screenId = msg('E0003', 'スクリーン');
  if (Object.keys(errors).length > 0) return { errors };

  // 登録する日付の一覧
  const dates: string[] = [];
  if (!input.bulk) {
    dates.push(input.date);
  } else {
    for (let d = input.date, n = 0; d <= input.endDate && n < MAX_BULK_DAYS; d = addDays(d, 1), n++) {
      if (input.weekdays.includes(weekdayOf(d))) dates.push(d);
    }
    if (dates.length === 0) return { errors: { weekdays: msg('E0003', '曜日') } };
    if (input.endDate > addDays(input.date, MAX_BULK_DAYS - 1)) return { errors: { endDate: msg('E0003', '終了日') } };
  }

  const ranges: Range[] = dates.map((date) => {
    const start = jstDateTime(date, input.time);
    return { date, start, end: new Date(start.getTime() + movie!.durationMinutes * 60000) };
  });

  const overlaps = await findOverlaps(screen!.id, ranges);
  if (overlaps.length > 0) {
    if (!input.bulk) return { errors: { time: msg('E0033', jstTimeString(overlaps[0].startTime), overlaps[0].title) } };
    return { errors: { [FORM_ERROR]: msg('E0034', overlaps.map((o) => shortDate(o.range.date)).join('、')) } };
  }

  try {
    await prisma.screening.createMany({
      data: ranges.map((r) => ({
        movieId: movie!.id,
        screenId: screen!.id,
        startTime: r.start,
        endTime: r.end,
        // 管理画面からは上映形式を選ばない（字幕版として登録する）
        format: 'SUBTITLED' as const,
        status: 'SCHEDULED' as const,
      })),
    });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.schedules());
  const where = `screen=${screen!.id}&week=${mondayOf(input.date)}`;
  redirect(input.bulk ? `${adminRoutes.schedules()}?${where}&created=${ranges.length}` : `${adminRoutes.schedules()}?${where}&msg=I0001`);
}

// 10 編集・中止

/** 予約済みの座席数（有効な予約）と、予約件数 */
async function reservationCounts(screeningId: bigint) {
  const [seats, bookings] = await Promise.all([
    prisma.bookingSeat.count({ where: { screeningId, booking: { status: 'CONFIRMED' } } }),
    prisma.booking.count({ where: { screeningId, status: 'CONFIRMED' } }),
  ]);
  return { reservedSeats: seats, reservedBookingCount: bookings };
}

/** 上映スケジュールを更新する */
export async function updateScreening(idText: string, rawInput: ScreeningInput): Promise<ActionResult> {
  await requireAdminAction();
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);
  const input = sanitize({ ...rawInput, bulk: false });

  const current = await prisma.screening.findUnique({ where: { id } });
  if (!current || current.status === 'CANCELLED') return { errors: { [FORM_ERROR]: msg('E0006') } };

  const changed =
    input.movieId !== current.movieId.toString() ||
    input.screenId !== current.screenId.toString() ||
    input.date !== jstDateString(current.startTime) ||
    input.time !== jstTimeString(current.startTime);

  // 予約済みの座席がある枠は、映画・スクリーン・日時を変えられない
  if (changed && (await reservationCounts(id)).reservedSeats > 0) return { errors: { [FORM_ERROR]: msg('I0036') } };

  const { movie, screen } = await loadTargets(input, current.screenId.toString());
  const errors: FieldErrors = validateScreening(input, {
    today: currentBusinessDate(),
    releaseDate: movie?.releaseDate ? movie.releaseDate.toISOString().slice(0, 10) : '',
    // 日付を変えていなければ、過去の日付でも保存できる
    checkPast: input.date !== jstDateString(current.startTime),
    checkStep: input.time !== jstTimeString(current.startTime),
  });
  if (!errors.movieId && !movie) errors.movieId = msg('E0003', '映画');
  if (!errors.screenId && !screen) errors.screenId = msg('E0003', 'スクリーン');
  if (Object.keys(errors).length > 0) return { errors };

  const start = jstDateTime(input.date, input.time);
  const end = new Date(start.getTime() + movie!.durationMinutes * 60000);
  const overlaps = await findOverlaps(screen!.id, [{ date: input.date, start, end }], id);
  if (overlaps.length > 0) return { errors: { time: msg('E0033', jstTimeString(overlaps[0].startTime), overlaps[0].title) } };

  try {
    await prisma.screening.update({
      where: { id },
      data: { movieId: movie!.id, screenId: screen!.id, startTime: start, endTime: end },
    });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.schedules());
  redirect(`${adminRoutes.schedules()}?screen=${screen!.id}&week=${mondayOf(input.date)}&msg=I0001`);
}

/** 上映を中止する（予約の全額返金・通知、座席交換と館内注文の取り消し） */
export async function cancelScreening(idText: string): Promise<ActionResult> {
  await requireAdminAction();
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  const screening = await prisma.screening.findUnique({
    where: { id },
    include: { movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } },
  });
  if (!screening || screening.status === 'CANCELLED') return { errors: { [FORM_ERROR]: msg('E0006') } };

  const now = new Date();
  let refunded: { id: bigint; userId: string | null; email: string | null; name: string | null; bookingNumber: string }[];
  try {
    refunded = await prisma.$transaction(
      async (tx) => {
        await tx.screening.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: now } });

        const bookings = await tx.booking.findMany({
          where: { screeningId: id, status: { in: ['CONFIRMED', 'PENDING'] } },
          select: {
            id: true,
            status: true,
            paymentStatus: true,
            userId: true,
            bookingNumber: true,
            guestName: true,
            guestEmail: true,
            user: { select: { email: true, name: true } },
          },
        });
        const ids = bookings.map((b) => b.id);

        // 座席の確保は、この上映のぶんをすべて解除する
        await tx.screeningSeatLock.deleteMany({ where: { screeningId: id } });
        for (const b of bookings) {
          await tx.booking.update({
            where: { id: b.id },
            data: {
              status: 'CANCELLED',
              cancelledAt: now,
              paymentStatus: b.paymentStatus === 'COMPLETED' ? 'REFUNDED' : 'FAILED',
            },
          });
        }
        await tx.seatMoveRequest.updateMany({ where: { screeningId: id, status: 'PENDING' }, data: { status: 'CANCELLED', respondedAt: now } });
        if (ids.length > 0) {
          await tx.concessionOrder.updateMany({ where: { bookingId: { in: ids }, status: 'PENDING' }, data: { status: 'CANCELLED' } });
        }

        // 会員への通知（アプリ内）。返金した（有効だった）予約だけに知らせる
        const confirmed = bookings.filter((b) => b.status === 'CONFIRMED');
        const when = formatDateTime(screening.startTime);
        for (const b of confirmed) {
          if (!b.userId) continue;
          await tx.userNotification.create({
            data: {
              userId: b.userId,
              bookingId: b.id,
              kind: 'GENERAL',
              title: '上映中止のお知らせ',
              body: `ご予約の『${screening.movie.titleJa}』（${when}・${screening.screen.conceptName}）は、都合により上映が中止となりました。ご予約は全額返金いたします。`,
              href: '/mypage/history',
            },
          });
        }
        return confirmed.map((b) => ({
          id: b.id,
          userId: b.userId,
          email: b.user?.email ?? b.guestEmail,
          name: b.user?.name ?? b.guestName,
          bookingNumber: b.bookingNumber,
        }));
      },
      { timeout: 30000 },
    );
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  // メールは中止の処理の後に送る（失敗した予約は W0039 で知らせる）
  const when = formatDateTime(screening.startTime);
  const mailResults = await Promise.all(
    refunded.map(async (b) => {
      if (!b.email) return b.userId ? null : b.bookingNumber; // 会員はアプリ内通知が届いている
      try {
        await sendMail({
          to: b.email,
          subject: '【HAL CINEMA】上映中止のお知らせ',
          text: [
            `${b.name ?? 'お客様'} 様`,
            '',
            `ご予約いただいていた下記の上映は、都合により中止となりました。`,
            `ご予約は全額返金いたします。ご迷惑をおかけし申し訳ありません。`,
            '',
            `予約番号：${b.bookingNumber}`,
            `作品：${screening.movie.titleJa}`,
            `日時：${when}`,
            `スクリーン：${screening.screen.conceptName}`,
          ].join('\n'),
        });
        return null;
      } catch (e) {
        console.error('[cancelScreening] メール送信に失敗しました', b.bookingNumber, e);
        return b.bookingNumber;
      }
    }),
  );
  const mailFailed = mailResults.filter((n): n is string => n !== null);

  const query = new URLSearchParams({
    screen: screening.screenId.toString(),
    week: mondayOf(jstDateString(screening.startTime)),
    refunded: String(refunded.length),
  });
  if (mailFailed.length > 0) {
    query.set('mailFailed', String(mailFailed.length));
    // URL が長くなりすぎないよう、予約番号は先頭の MAIL_FAILED_SHOWN 件まで渡す
    query.set('mailFailedNos', mailFailed.slice(0, MAIL_FAILED_SHOWN).join(','));
  }

  revalidatePath(adminRoutes.schedules());
  redirect(`${adminRoutes.schedules()}?${query.toString()}`);
}

// 自動編成

/** 自動編成で組む日数（今日から2週間） */
const AUTO_FILL_ADMIN_DAYS = 14;

/** 上映回のないスクリーンに、今日から2週間分の上映回を自動で組む */
export async function autoFillSchedules(fd: FormData): Promise<void> {
  await requireAdminAction();
  const created = await ensureUpcomingScreenings(AUTO_FILL_ADMIN_DAYS);
  const q = new URLSearchParams({ created: String(created) });
  const screen = String(fd.get('screen') ?? '');
  const week = String(fd.get('week') ?? '');
  if (/^\d+$/.test(screen)) q.set('screen', screen);
  if (/^\d{4}-\d{2}-\d{2}$/.test(week)) q.set('week', week);
  revalidatePath(adminRoutes.schedules());
  redirect(`${adminRoutes.schedules()}?${q.toString()}`);
}
