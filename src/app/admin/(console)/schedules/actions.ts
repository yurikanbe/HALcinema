'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { formatDateTime } from '@/lib/admin/dates';
import { sendMail } from '@/lib/admin/mailer';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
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
import { lockingCounts } from './queries';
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
          select: { id: true, slug: true, durationMinutes: true, releaseDate: true, screeningEndDate: true, theaterTypes: true },
        })
      : null,
    /^\d+$/.test(input.screenId)
      ? prisma.screen.findUnique({
          where: { id: BigInt(input.screenId) },
          select: { id: true, status: true, theater: { select: { name: true } } },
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
  await requireAdminAction();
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
        // 同時に中止したときに二重に返金・通知しないよう、中止できたときだけ進める
        const claimed = await tx.screening.updateMany({
          where: { id, status: { not: 'CANCELLED' } },
          data: { status: 'CANCELLED', cancelledAt: now },
        });
        if (claimed.count === 0) throw new Error('ALREADY_CANCELLED');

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
  await requireAdminAction();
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

  try {
    return await prisma.$transaction(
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
  } catch {
    return fail(msg('E0006'));
  } finally {
    revalidatePath(adminRoutes.schedules());
  }
}
