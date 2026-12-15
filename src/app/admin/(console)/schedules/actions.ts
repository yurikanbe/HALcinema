'use server';

import type { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { formatDateTime } from '@/lib/admin/dates';
import { sendMail } from '@/lib/admin/mailer';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { AUTO_FILL_LOCK_KEY, ensureUpcomingScreenings, formatsForSlug } from '@/lib/movies/screeningAutoFill';
import { THEATER_TYPES } from '@/lib/admin/constants';
import { BOARD_END, BOARD_START, BOARD_STEP, findConflicts, minuteLabel, type BoardItem } from './board';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import {
  addDays,
  currentBusinessDate,
  isDateString,
  jstDateString,
  jstDateTime,
  jstTimeString,
  mondayOf,
  shortDate,
  weekdayOf,
} from './time';
import { validateScreening, type ScreeningInput } from './validation';
import { activeLockWhere, lockingCounts } from './queries';
import { THEATER_ID_BY_NAME } from '@/lib/booking/pricing';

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
      ? prisma.movie.findUnique({
          where: { id: BigInt(input.movieId) },
          select: { id: true, slug: true, titleJa: true, durationMinutes: true, releaseDate: true, screeningEndDate: true, theaterTypes: true },
        })
      : null,
    /^\d+$/.test(input.screenId)
      ? prisma.screen.findUnique({
          where: { id: BigInt(input.screenId) },
          select: { id: true, status: true, conceptName: true, theater: { select: { name: true } } },
        })
      : null,
  ]);
  const screenOk = !!screen && (screen.status === 'ACTIVE' || input.screenId === allowSuspendedScreenId);
  return { movie, screen: screenOk ? screen : null };
}

type Targets = Awaited<ReturnType<typeof loadTargets>>;

/** 作品の上映シアター・上映終了日に合っているか（自動編成・並べ替えモードと同じ決まり） */
function checkMovieRules({ movie, screen }: Targets, lastDate: string, dateField: 'date' | 'endDate', errors: FieldErrors) {
  if (!movie || !screen) return;
  // 上映シアターを決めていない作品は、手動ではどこでも組める
  const theaterType = THEATER_ID_BY_NAME[screen.theater?.name ?? ''];
  if (!errors.screenId && theaterType && movie.theaterTypes.length > 0 && !movie.theaterTypes.includes(theaterType)) {
    errors.screenId = msg('E0036', screen.theater!.name);
  }
  const endDate = movie.screeningEndDate?.toISOString().slice(0, 10);
  if (endDate && lastDate > endDate && !errors[dateField]) {
    errors[dateField] = msg('E0037', endDate.replaceAll('-', '/'));
  }
}

// 09 登録

/** 1件、または複数日にまとめて登録する。1件でも重なれば全件登録しない（E0034） */
export async function createScreenings(rawInput: ScreeningInput): Promise<ActionResult> {
  const actor = await requireAdminAction();
  const input = sanitize(rawInput);
  const targets = await loadTargets(input);
  const { movie, screen } = targets;

  const errors: FieldErrors = validateScreening(input, {
    today: currentBusinessDate(),
    releaseDate: movie?.releaseDate ? movie.releaseDate.toISOString().slice(0, 10) : '',
    checkPast: true,
  });
  if (!errors.movieId && !movie) errors.movieId = msg('E0003', '映画');
  if (!errors.screenId && !screen) errors.screenId = msg('E0003', 'スクリーン');
  checkMovieRules(targets, input.bulk ? input.endDate : input.date, input.bulk ? 'endDate' : 'date', errors);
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
        // 上映形式は選ばない（作品の先頭の形式。邦画はオリジナル）
        format: formatsForSlug(movie!.slug)[0],
        status: 'SCHEDULED' as const,
      })),
    });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  await recordAudit(actor, {
    action: 'SCREENING_CREATE',
    targetType: 'schedule',
    summary: input.bulk
      ? `『${movie!.titleJa}』を${screen!.conceptName}の ${input.time} に${ranges.length}件登録（${shortDate(ranges[0].date)}〜${shortDate(ranges[ranges.length - 1].date)}）`
      : `『${movie!.titleJa}』を${screen!.conceptName}の ${shortDate(input.date)} ${input.time} に登録`,
  });

  revalidatePath(adminRoutes.schedules());
  const where = `screen=${screen!.id}&week=${mondayOf(input.date)}`;
  redirect(input.bulk ? `${adminRoutes.schedules()}?${where}&created=${ranges.length}` : `${adminRoutes.schedules()}?${where}&msg=I0001`);
}

// 10 編集・中止

/** 映画・スクリーン・日時を変えられない上映か（確定した予約の席か、有効な座席の確保がある） */
async function isLocked(screeningId: bigint): Promise<boolean> {
  const row = await prisma.screening.findUnique({
    where: { id: screeningId },
    select: { _count: { select: lockingCounts(new Date()) } },
  });
  return !!row && (row._count.bookingSeats > 0 || row._count.screeningSeatLocks > 0);
}

/** 上映スケジュールを更新する */
export async function updateScreening(idText: string, rawInput: ScreeningInput): Promise<ActionResult> {
  const actor = await requireAdminAction();
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);
  const input = sanitize({ ...rawInput, bulk: false });

  const current = await prisma.screening.findUnique({
    where: { id },
    include: { movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } },
  });
  if (!current || current.status === 'CANCELLED') return { errors: { [FORM_ERROR]: msg('E0006') } };

  const changed =
    input.movieId !== current.movieId.toString() ||
    input.screenId !== current.screenId.toString() ||
    input.date !== jstDateString(current.startTime) ||
    input.time !== jstTimeString(current.startTime);

  // 予約済みの座席がある枠は、映画・スクリーン・日時を変えられない
  if (changed && (await isLocked(id))) return { errors: { [FORM_ERROR]: msg('I0036') } };

  const targets = await loadTargets(input, current.screenId.toString());
  const { movie, screen } = targets;
  const errors: FieldErrors = validateScreening(input, {
    today: currentBusinessDate(),
    releaseDate: movie?.releaseDate ? movie.releaseDate.toISOString().slice(0, 10) : '',
    // 日付を変えていなければ、過去の日付でも保存できる
    checkPast: input.date !== jstDateString(current.startTime),
    checkStep: input.time !== jstTimeString(current.startTime),
  });
  if (!errors.movieId && !movie) errors.movieId = msg('E0003', '映画');
  if (!errors.screenId && !screen) errors.screenId = msg('E0003', 'スクリーン');
  // 変えたときだけ確かめる（以前に組んだ枠は、そのまま保存できる）
  if (changed) checkMovieRules(targets, input.date, 'date', errors);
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
  if (changed) {
    await recordAudit(actor, {
      action: 'SCREENING_UPDATE',
      targetType: 'screening',
      targetId: idText,
      summary: `『${current.movie.titleJa}』${current.screen.conceptName} ${formatDateTime(current.startTime)} → 『${movie!.titleJa}』${screen!.conceptName} ${formatDateTime(start)}`,
    });
  }

  revalidatePath(adminRoutes.schedules());
  redirect(`${adminRoutes.schedules()}?screen=${screen!.id}&week=${mondayOf(input.date)}&msg=I0001`);
}

// 中止した上映の後片付けに使う、上映の内容
interface CancelTarget {
  id: bigint;
  title: string;
  startTime: Date;
  screenName: string;
}

// 中止で返金した予約（メールの宛先）
interface RefundedBooking {
  userId: string | null;
  email: string | null;
  name: string | null;
  bookingNumber: string;
  target: CancelTarget;
}

/** 中止にした上映の後片付け（予約の返金・座席の確保の解除・座席交換と館内注文と空き待ちの取り消し・会員への通知） */
async function cleanUpCancelledScreenings(tx: Prisma.TransactionClient, targets: CancelTarget[], now: Date): Promise<RefundedBooking[]> {
  if (targets.length === 0) return [];
  const ids = targets.map((t) => t.id);
  const targetById = new Map(targets.map((t) => [t.id.toString(), t]));
  const bookings = await tx.booking.findMany({
    where: { screeningId: { in: ids }, status: { in: ['CONFIRMED', 'PENDING'] } },
    select: {
      id: true,
      screeningId: true,
      status: true,
      paymentStatus: true,
      userId: true,
      bookingNumber: true,
      guestName: true,
      guestEmail: true,
      user: { select: { email: true, name: true } },
    },
  });
  const bookingIds = bookings.map((b) => b.id);

  // 座席の確保は、この上映のぶんをすべて解除する
  await tx.screeningSeatLock.deleteMany({ where: { screeningId: { in: ids } } });
  // 支払い済みは返金、それ以外は失敗として、まとめて取り消す
  const paidIds = bookings.filter((b) => b.paymentStatus === 'COMPLETED').map((b) => b.id);
  const unpaidIds = bookings.filter((b) => b.paymentStatus !== 'COMPLETED').map((b) => b.id);
  if (paidIds.length > 0) {
    await tx.booking.updateMany({ where: { id: { in: paidIds } }, data: { status: 'CANCELLED', cancelledAt: now, paymentStatus: 'REFUNDED' } });
  }
  if (unpaidIds.length > 0) {
    await tx.booking.updateMany({ where: { id: { in: unpaidIds } }, data: { status: 'CANCELLED', cancelledAt: now, paymentStatus: 'FAILED' } });
  }
  await tx.seatMoveRequest.updateMany({ where: { screeningId: { in: ids }, status: 'PENDING' }, data: { status: 'CANCELLED', respondedAt: now } });
  await tx.screeningWaitlist.deleteMany({ where: { screeningId: { in: ids } } });
  if (bookingIds.length > 0) {
    await tx.concessionOrder.updateMany({ where: { bookingId: { in: bookingIds }, status: 'PENDING' }, data: { status: 'CANCELLED' } });
  }

  // 会員への通知（アプリ内）。返金した（有効だった）予約だけに知らせる
  const confirmed = bookings.filter((b) => b.status === 'CONFIRMED');
  const notices = confirmed.flatMap((b) => {
    if (!b.userId) return [];
    const target = targetById.get(b.screeningId.toString())!;
    return [
      {
        userId: b.userId,
        bookingId: b.id,
        kind: 'GENERAL' as const,
        title: '上映中止のお知らせ',
        body: `ご予約の『${target.title}』（${formatDateTime(target.startTime)}・${target.screenName}）は、都合により上映が中止となりました。ご予約は全額返金いたします。`,
        href: '/mypage/history',
      },
    ];
  });
  if (notices.length > 0) await tx.userNotification.createMany({ data: notices });
  return confirmed.map((b) => ({
    userId: b.userId,
    email: b.user?.email ?? b.guestEmail,
    name: b.user?.name ?? b.guestName,
    bookingNumber: b.bookingNumber,
    target: targetById.get(b.screeningId.toString())!,
  }));
}

/** 上映中止のメールを送り、送れなかった予約の予約番号を返す（会員でメールのない予約はアプリ内通知で足りる） */
async function sendCancelMails(refunded: RefundedBooking[]): Promise<string[]> {
  const results = await Promise.all(
    refunded.map(async (b) => {
      if (!b.email) return b.userId ? null : b.bookingNumber;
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
            `作品：${b.target.title}`,
            `日時：${formatDateTime(b.target.startTime)}`,
            `スクリーン：${b.target.screenName}`,
          ].join('\n'),
        });
        return null;
      } catch (e) {
        console.error('[cancelScreening] メール送信に失敗しました', b.bookingNumber, e);
        return b.bookingNumber;
      }
    }),
  );
  return results.filter((n): n is string => n !== null);
}

/** 上映を中止する（予約の全額返金・通知、座席交換と館内注文の取り消し） */
export async function cancelScreening(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction();
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  const screening = await prisma.screening.findUnique({
    where: { id },
    include: { movie: { select: { titleJa: true } }, screen: { select: { conceptName: true } } },
  });
  if (!screening || screening.status === 'CANCELLED') return { errors: { [FORM_ERROR]: msg('E0006') } };

  const now = new Date();
  const target: CancelTarget = { id, title: screening.movie.titleJa, startTime: screening.startTime, screenName: screening.screen.conceptName };
  let refunded: RefundedBooking[];
  try {
    refunded = await prisma.$transaction(
      async (tx) => {
        // 同時に中止したときに二重に返金・通知しないよう、中止できたときだけ進める
        const claimed = await tx.screening.updateMany({
          where: { id, status: { not: 'CANCELLED' } },
          data: { status: 'CANCELLED', cancelledAt: now },
        });
        if (claimed.count === 0) throw new Error('ALREADY_CANCELLED');
        return cleanUpCancelledScreenings(tx, [target], now);
      },
      { timeout: 30000 },
    );
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  // メールは中止の処理の後に送る（失敗した予約は W0039 で知らせる）
  const mailFailed = await sendCancelMails(refunded);
  await recordAudit(actor, {
    action: 'SCREENING_CANCEL',
    targetType: 'screening',
    targetId: idText,
    summary: `『${target.title}』${formatDateTime(target.startTime)}・${target.screenName} を中止（返金 ${refunded.length}件）`,
  });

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
  const actor = await requireAdminAction();
  const created = await ensureUpcomingScreenings(AUTO_FILL_ADMIN_DAYS);
  if (created > 0) {
    await recordAudit(actor, {
      action: 'SCHEDULE_AUTO_FILL',
      targetType: 'schedule',
      summary: `今日から${AUTO_FILL_ADMIN_DAYS}日分の空いたスクリーンに${created}件の上映回を自動で組んだ`,
    });
  }
  const q = new URLSearchParams({ created: String(created) });
  const screen = String(fd.get('screen') ?? '');
  const week = String(fd.get('week') ?? '');
  if (/^\d+$/.test(screen)) q.set('screen', screen);
  if (/^\d{4}-\d{2}-\d{2}$/.test(week)) q.set('week', week);
  revalidatePath(adminRoutes.schedules());
  redirect(`${adminRoutes.schedules()}?${q.toString()}`);
}

// 並べ替えモード

export interface BoardSaveInput {
  date: string;
  theater: string;
  /** 動かした上映（開始は営業日の 0:00 からの分） */
  moves: { id: string; screenId: string; start: number }[];
  /** 追加した上映 */
  adds: { movieId: string; screenId: string; start: number }[];
}

export type BoardSaveResult = { ok: true; moved: number; added: number } | { ok: false; error: string };

/** 並べ替えモードの変更をまとめて保存する（すべて確認してから、全部か何もしないかで反映） */
export async function saveScheduleBoard(raw: BoardSaveInput): Promise<BoardSaveResult> {
  const actor = await requireAdminAction();
  /** 失敗の結果を作る */
  const fail = (error: string): BoardSaveResult => ({ ok: false, error });
  const theater = THEATER_TYPES.find((t) => t.value === raw?.theater);
  const date = typeof raw?.date === 'string' ? raw.date : '';
  if (!theater || !isDateString(date)) return fail(msg('E0006'));
  if (date < currentBusinessDate()) return fail(msg('E0030'));

  /** 数字の文字列か */
  const isId = (v: unknown): v is string => typeof v === 'string' && /^\d{1,18}$/.test(v);
  /** 開始（分）が範囲内の5分刻みか */
  const isStart = (v: unknown): v is number =>
    Number.isInteger(v) && (v as number) >= BOARD_START && (v as number) < BOARD_END && (v as number) % BOARD_STEP === 0;
  const moves = Array.isArray(raw.moves) ? raw.moves : [];
  const adds = Array.isArray(raw.adds) ? raw.adds : [];
  if (moves.length + adds.length === 0) return { ok: true, moved: 0, added: 0 };
  if (moves.length + adds.length > 200) return fail(msg('E0006'));
  if (moves.some((m) => !isId(m?.id) || !isId(m?.screenId) || !isStart(m?.start))) return fail(msg('E0006'));
  if (adds.some((a) => !isId(a?.movieId) || !isId(a?.screenId) || !isStart(a?.start))) return fail(msg('E0006'));
  if (new Set(moves.map((m) => m.id)).size !== moves.length) return fail(msg('E0006'));

  const dayStart = jstDateTime(date, '00:00');
  /** その日の0時から数えた分を日時にする */
  const at = (minute: number) => new Date(dayStart.getTime() + minute * 60000);
  const now = Date.now();

  // 操作履歴に残す変更の中身
  const details: string[] = [];
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // 自動編成と同時に動かないよう、同じロックを取る
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUTO_FILL_LOCK_KEY})`;
        const screens = await tx.screen.findMany({
          where: { status: 'ACTIVE', theater: { name: theater.label } },
          select: { id: true },
        });
        const screenIds = new Set(screens.map((s) => s.id.toString()));
        const current = await tx.screening.findMany({
          where: {
            status: 'SCHEDULED',
            screenId: { in: screens.map((s) => s.id) },
            startTime: { gte: jstDateTime(date, '09:00'), lt: jstDateTime(addDays(date, 1), '09:00') },
          },
          select: {
            id: true,
            screenId: true,
            startTime: true,
            endTime: true,
            movie: { select: { titleJa: true } },
            _count: { select: lockingCounts(new Date(now)) },
          },
        });
        const byId = new Map(current.map((s) => [s.id.toString(), s]));

        // 動かす上映の確認
        for (const m of moves) {
          const s = byId.get(m.id);
          if (!s || !screenIds.has(m.screenId)) return fail(msg('E0006'));
          if (s._count.bookingSeats > 0 || s._count.screeningSeatLocks > 0) return fail(msg('I0036'));
          if (at(m.start).getTime() <= now || s.startTime.getTime() <= now) return fail(msg('E0030'));
        }

        // 追加する上映の確認（上映シアター・公開日・上映終了日）
        const movieIds = [...new Set(adds.map((a) => a.movieId))];
        const movies = await tx.movie.findMany({
          where: { id: { in: movieIds.map((id) => BigInt(id)) } },
          select: { id: true, slug: true, titleJa: true, durationMinutes: true, releaseDate: true, screeningEndDate: true, theaterTypes: true, isActive: true },
        });
        const movieById = new Map(movies.map((m) => [m.id.toString(), m]));
        for (const a of adds) {
          const movie = movieById.get(a.movieId);
          if (!movie || !movie.isActive || !screenIds.has(a.screenId)) return fail(msg('E0006'));
          if (!movie.theaterTypes.includes(theater.value)) return fail(msg('E0003', '上映シアター'));
          if (!movie.releaseDate || movie.releaseDate.toISOString().slice(0, 10) > date) return fail(msg('E0031'));
          if (movie.screeningEndDate && movie.screeningEndDate.toISOString().slice(0, 10) < date) return fail(msg('E0006'));
          if (at(a.start).getTime() <= now) return fail(msg('E0030'));
          if (a.start + movie.durationMinutes > BOARD_END) return fail(msg('E0006'));
        }

        // 反映後の状態で、入れ替え時間を含めた重なりを確かめる
        const moveById = new Map(moves.map((m) => [m.id, m]));
        const titleByKey = new Map<string, { title: string; start: number }>();
        const items: BoardItem[] = current.map((s) => {
          const key = s.id.toString();
          const mv = moveById.get(key);
          const start = mv ? mv.start : Math.round((s.startTime.getTime() - dayStart.getTime()) / 60000);
          titleByKey.set(key, { title: s.movie.titleJa, start });
          return {
            key,
            screenId: mv ? mv.screenId : s.screenId.toString(),
            start,
            duration: Math.round((s.endTime.getTime() - s.startTime.getTime()) / 60000),
          };
        });
        adds.forEach((a, i) => {
          const movie = movieById.get(a.movieId)!;
          titleByKey.set(`new-${i}`, { title: movie.titleJa, start: a.start });
          items.push({ key: `new-${i}`, screenId: a.screenId, start: a.start, duration: movie.durationMinutes });
        });
        const conflicts = findConflicts(items);
        if (conflicts.size > 0) {
          const other = titleByKey.get([...conflicts.values()][0])!;
          return fail(msg('E0033', minuteLabel(other.start), other.title));
        }

        for (const m of moves) {
          const s = byId.get(m.id)!;
          const before = Math.round((s.startTime.getTime() - dayStart.getTime()) / 60000);
          details.push(`『${s.movie.titleJa}』${minuteLabel(before)}→${minuteLabel(m.start)}`);
          const duration = s.endTime.getTime() - s.startTime.getTime();
          await tx.screening.update({
            where: { id: s.id },
            data: { screenId: BigInt(m.screenId), startTime: at(m.start), endTime: new Date(at(m.start).getTime() + duration) },
          });
        }
        // 字幕・吹替のある作品は、その日の追加分で交互にする
        const formatCount = new Map<string, number>();
        if (adds.length > 0) {
          await tx.screening.createMany({
            data: adds.map((a) => {
              const movie = movieById.get(a.movieId)!;
              details.push(`『${movie.titleJa}』${minuteLabel(a.start)}を追加`);
              const formats = formatsForSlug(movie.slug);
              const n = formatCount.get(a.movieId) ?? 0;
              formatCount.set(a.movieId, n + 1);
              return {
                movieId: movie.id,
                screenId: BigInt(a.screenId),
                startTime: at(a.start),
                endTime: at(a.start + movie.durationMinutes),
                format: formats[n % formats.length],
                status: 'SCHEDULED' as const,
              };
            }),
          });
        }
        return { ok: true as const, moved: moves.length, added: adds.length };
      },
      { timeout: 20000 },
    );
    if (result.ok) {
      await recordAudit(actor, {
        action: 'SCHEDULE_BOARD_SAVE',
        targetType: 'schedule',
        summary: `${theater.label} ${shortDate(date)}：移動 ${result.moved}件・追加 ${result.added}件（${details.join('、')}）`,
      });
    }
    return result;
  } catch {
    return fail(msg('E0006'));
  } finally {
    revalidatePath(adminRoutes.schedules());
  }
}

// 1日分のコピー

export interface DayCopyInput {
  sourceDate: string;
  targetDate: string;
  /** starry / abyss / cyber、または 'all'（全シアター） */
  theater: string;
}

// 置き換えの途中で予約が入ったときの印
const COPY_CONFLICT = 'COPY_CONFLICT';

export type DayCopyResult = { ok: true; copied: number; replaced: number; skipped: number } | { ok: false; error: string };

/** 1日分の上映（シアター単位か全シアター）を別の日へコピーする。コピー先の予約のない上映は置き換える */
export async function copyScheduleDay(raw: DayCopyInput): Promise<DayCopyResult> {
  const actor = await requireAdminAction();
  /** 失敗の結果を作る */
  const fail = (error: string): DayCopyResult => ({ ok: false, error });
  const sourceDate = typeof raw?.sourceDate === 'string' ? raw.sourceDate : '';
  const targetDate = typeof raw?.targetDate === 'string' ? raw.targetDate : '';
  const theater = raw?.theater === 'all' ? null : THEATER_TYPES.find((t) => t.value === raw?.theater);
  if (!isDateString(sourceDate) || !isDateString(targetDate) || theater === undefined) return fail(msg('E0006'));
  // 今日はもう始まった回があるため、コピー先にしない
  if (targetDate <= currentBusinessDate()) return fail(msg('E0041'));
  if (sourceDate === targetDate) return fail(msg('E0038'));

  const now = new Date();
  /** 営業日（9:00 から翌 9:00）の範囲 */
  const dayRange = (date: string) => ({ gte: jstDateTime(date, '09:00'), lt: jstDateTime(addDays(date, 1), '09:00') });
  const sourceStart = jstDateTime(sourceDate, '00:00');
  const targetStart = jstDateTime(targetDate, '00:00');
  const scope = theater ? { status: 'ACTIVE' as const, theater: { name: theater.label } } : { status: 'ACTIVE' as const };
  const scopeLabel = theater ? theater.label : '全シアター';
  // 置き換えで中止した上映の、返金した予約（ふつうは0件。読んだ後に入った予約だけ）
  let refunded: RefundedBooking[] = [];

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // 自動編成・並べ替えと同時に動かないよう、同じロックを取る
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUTO_FILL_LOCK_KEY})`;
        const [source, existing] = await Promise.all([
          tx.screening.findMany({
            where: { status: 'SCHEDULED', screen: scope, startTime: dayRange(sourceDate) },
            select: {
              screenId: true,
              startTime: true,
              endTime: true,
              format: true,
              screen: { select: { theater: { select: { name: true } } } },
              movie: { select: { id: true, isActive: true, releaseDate: true, screeningEndDate: true, theaterTypes: true } },
            },
          }),
          tx.screening.findMany({
            where: { status: 'SCHEDULED', screen: scope, startTime: dayRange(targetDate) },
            select: {
              id: true,
              startTime: true,
              movie: { select: { titleJa: true } },
              screen: { select: { conceptName: true } },
              _count: { select: { ...lockingCounts(now), bookings: true, seatMoveRequests: true } },
            },
          }),
        ]);
        if (source.length === 0) return fail(msg('E0040'));
        const locked = existing.filter((s) => s._count.bookingSeats > 0 || s._count.screeningSeatLocks > 0);
        if (locked.length > 0) return fail(msg('E0039', locked.length));

        // コピー先の日に上映できない作品と、上映しない設定のシアターの回は写さない（何も変える前に決める）
        const data: Prisma.ScreeningCreateManyInput[] = [];
        for (const s of source) {
          const release = s.movie.releaseDate?.toISOString().slice(0, 10);
          const end = s.movie.screeningEndDate?.toISOString().slice(0, 10);
          const theaterType = THEATER_ID_BY_NAME[s.screen.theater?.name ?? ''];
          const theaterOk = !theaterType || s.movie.theaterTypes.length === 0 || s.movie.theaterTypes.includes(theaterType);
          const showable = s.movie.isActive && !!release && release <= targetDate && (!end || end >= targetDate);
          if (!showable || !theaterOk) continue;
          const startTime = new Date(targetStart.getTime() + (s.startTime.getTime() - sourceStart.getTime()));
          data.push({
            movieId: s.movie.id,
            screenId: s.screenId,
            startTime,
            endTime: new Date(startTime.getTime() + (s.endTime.getTime() - s.startTime.getTime())),
            format: s.format,
            status: 'SCHEDULED',
          });
        }
        if (data.length === 0) return fail(msg('E0045'));

        // 置き換える上映：予約の記録が1件もなければ消し、あれば中止にする。
        // 読んだ後に予約が入っていたら、条件に合わず件数が減るので、全部やめる
        const removable = existing.filter((s) => s._count.bookings === 0 && s._count.seatMoveRequests === 0);
        const cancellable = existing.filter((s) => !removable.includes(s));
        if (removable.length > 0) {
          const deleted = await tx.screening.deleteMany({
            where: { id: { in: removable.map((s) => s.id) }, bookings: { none: {} }, seatMoveRequests: { none: {} } },
          });
          if (deleted.count !== removable.length) throw new Error(COPY_CONFLICT);
        }
        if (cancellable.length > 0) {
          const cancelled = await tx.screening.updateMany({
            where: {
              id: { in: cancellable.map((s) => s.id) },
              status: 'SCHEDULED',
              bookingSeats: { none: { booking: { status: 'CONFIRMED' } } },
              screeningSeatLocks: { none: activeLockWhere(now) },
            },
            data: { status: 'CANCELLED', cancelledAt: now },
          });
          if (cancelled.count !== cancellable.length) throw new Error(COPY_CONFLICT);
          // 上映の中止と同じ後片付け（支払い待ちの予約・座席の確保・空き待ちなど）
          refunded = await cleanUpCancelledScreenings(
            tx,
            cancellable.map((s) => ({ id: s.id, title: s.movie.titleJa, startTime: s.startTime, screenName: s.screen.conceptName })),
            now,
          );
        }

        await tx.screening.createMany({ data });
        return { ok: true as const, copied: data.length, replaced: existing.length, skipped: source.length - data.length };
      },
      { timeout: 30000 },
    );
    if (result.ok) {
      await sendCancelMails(refunded);
      await recordAudit(actor, {
        action: 'SCHEDULE_DAY_COPY',
        targetType: 'schedule',
        summary: `${scopeLabel}の ${shortDate(sourceDate)} を ${shortDate(targetDate)} にコピー（${result.copied}件・置き換え ${result.replaced}件・対象外 ${result.skipped}件）`,
      });
    }
    return result;
  } catch (error) {
    return fail(error instanceof Error && error.message === COPY_CONFLICT ? msg('E0046') : msg('E0006'));
  } finally {
    revalidatePath(adminRoutes.schedules());
  }
}
