import { prisma } from '@/lib/prisma';
import { formatDateTime, jstDbDate, startOfJstDay, startOfJstMonth } from '@/lib/admin/dates';
import { deliverDueAnnouncements } from '../news/delivery';
import { presets } from '../sales/period';
import { getTotalSales } from '../sales/summary';
import { mailQueueSummary, undeliveredMails } from '@/lib/mail/queue';
import { can, isAllowed, type PermissionHolder } from '@/lib/admin/permissions';

/** ダッシュボードの各領域のデータ取得（権限確認は呼び出し側で行う） */

export interface KpiData {
  todayShows: number;
  todayReservations: number;
  /** 売上を見る権限がなければ表示しないため null */
  monthSales: number | null;
  monthNewMembers: number;
}

/** ダッシュボードの KPI を集計する（今月の売上は売上を見る権限があるときだけ） */
export async function loadKpis(showSales: boolean): Promise<KpiData> {
  const dayStart = startOfJstDay();
  const dayEnd = startOfJstDay(new Date(), 1);
  const monthStart = startOfJstMonth();
  const monthEnd = startOfJstMonth(new Date(), 1);

  const [todayShows, todayReservations, sales, monthNewMembers] = await Promise.all([
    prisma.screening.count({ where: { startTime: { gte: dayStart, lt: dayEnd }, status: { not: 'CANCELLED' } } }),
    // 本日の上映に入っている確定済みの予約の件数
    prisma.booking.count({ where: { status: 'CONFIRMED', screening: { startTime: { gte: dayStart, lt: dayEnd } } } }),
    showSales
      ? // 売上サマリーの「今月」（月初〜今日、上映日基準・支払い済みの確定予約）と同じ集計を使う
        getTotalSales(presets().month.from, presets().month.to)
      : Promise.resolve(null),
    prisma.user.count({ where: { role: 'MEMBER', createdAt: { gte: monthStart, lt: monthEnd } } }),
  ]);

  return { todayShows, todayReservations, monthSales: sales, monthNewMembers };
}

export interface TodayShow {
  id: string;
  startTime: string;
  movieTitle: string;
  screenName: string;
  status: string;
  reserveRate: number; // 0〜100
}

/** 本日の上映一覧（開始時刻の昇順）。予約率 = 予約済み座席数 ÷ 座席数 */
export async function loadTodayShows(): Promise<TodayShow[]> {
  const rows = await prisma.screening.findMany({
    where: { startTime: { gte: startOfJstDay(), lt: startOfJstDay(new Date(), 1) } },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      startTime: true,
      status: true,
      movie: { select: { titleJa: true } },
      screen: { select: { conceptName: true, seatCount: true } },
      _count: { select: { bookingSeats: { where: { booking: { status: 'CONFIRMED' } } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id.toString(),
    startTime: r.startTime.toISOString(),
    movieTitle: r.movie.titleJa,
    screenName: r.screen.conceptName,
    status: r.status,
    reserveRate: r.screen.seatCount ? Math.round((r._count.bookingSeats / r.screen.seatCount) * 100) : 0,
  }));
}

/** 予約配信やメールの送り直しを扱える権限 */
export const MAIL_RULE = { permission: ['announcements.manage', 'schedules.edit'] } as const;

export interface TodoData {
  /** 見る権限のない項目は null（表示しない） */
  unscheduledMovies: { id: string; title: string; releaseDate: string | null }[] | null;
  pendingNews: { id: string; title: string; scheduledAt: string | null }[] | null;
  facilityAlerts: { id: string; name: string; place: string; status: string; nextInspectionOn: string | null }[] | null;
  mail: { pending: number; failed: number } | null;
  /** 上映中止のお知らせメールが届いていない予約（電話などで個別に知らせる） */
  cancelMailIssues: { bookingNumber: string; screeningId: string | null; screening: string; failed: boolean; attempts: number }[] | null;
}

/** 上映中止のお知らせメールが届いていない予約と、その上映 */
async function loadCancelMailIssues(): Promise<NonNullable<TodoData['cancelMailIssues']>> {
  const mails = await undeliveredMails('screening_cancel');
  const ids = [...new Set(mails.map((m) => m.refId).filter((id): id is string => !!id && /^\d+$/.test(id)))];
  const screenings = ids.length
    ? await prisma.screening.findMany({ where: { id: { in: ids.map(BigInt) } }, select: { id: true, startTime: true, movie: { select: { titleJa: true } } } })
    : [];
  const byId = new Map(screenings.map((s) => [s.id.toString(), `${s.movie.titleJa}（${formatDateTime(s.startTime)}）`]));
  return mails.map((m) => ({
    bookingNumber: m.label ?? '（予約番号なし）',
    screeningId: m.refId,
    screening: (m.refId && byId.get(m.refId)) || '（上映が見つかりません）',
    failed: m.failed,
    attempts: m.attempts,
  }));
}

/** 要対応：公開日が7日以内で上映枠がない映画、配信待ちのお知らせ、故障・点検期限切れの設備、送信できなかったメール、上映中止のお知らせが届いていない予約（権限のあるものだけ） */
export async function loadTodos(user: PermissionHolder): Promise<TodoData> {
  // 予約配信は自動では動かない。ダッシュボードを開いたとき、時刻が来た予約配信を先に配信する
  await deliverDueAnnouncements().catch((e) => console.error('[dashboard] 予約配信の実行に失敗しました', e));
  const [movies, news, facilities, mail, cancelMailIssues] = await Promise.all([
    can(user, 'movies.view')
      ? prisma.movie.findMany({
          where: {
            releaseDate: { gte: jstDbDate(0), lte: jstDbDate(7) },
            screenings: { none: { status: { not: 'CANCELLED' } } },
          },
          orderBy: { releaseDate: 'asc' },
          select: { id: true, titleJa: true, releaseDate: true },
        })
      : null,
    can(user, 'announcements.manage')
      ? prisma.memberAnnouncement.findMany({
          where: { status: 'SCHEDULED' },
          orderBy: { scheduledAt: 'asc' },
          select: { id: true, title: true, scheduledAt: true },
        })
      : null,
    can(user, 'facilities.view')
      ? prisma.facility.findMany({
          where: { OR: [{ status: { not: 'OPERATIONAL' } }, { nextInspectionOn: { lt: jstDbDate(0) } }] },
          orderBy: [{ status: 'desc' }, { nextInspectionOn: 'asc' }],
          take: 20,
          select: { id: true, name: true, status: true, location: true, nextInspectionOn: true, screen: { select: { conceptName: true } } },
        })
      : null,
    isAllowed(user, MAIL_RULE) ? mailQueueSummary() : null,
    can(user, 'schedules.edit') ? loadCancelMailIssues() : null,
  ]);
  return {
    unscheduledMovies: movies?.map((m) => ({ id: m.id.toString(), title: m.titleJa, releaseDate: m.releaseDate?.toISOString() ?? null })) ?? null,
    pendingNews: news?.map((n) => ({ id: n.id.toString(), title: n.title, scheduledAt: n.scheduledAt?.toISOString() ?? null })) ?? null,
    facilityAlerts:
      facilities?.map((f) => ({
        id: f.id.toString(),
        name: f.name,
        place: f.screen?.conceptName ?? f.location ?? '共用部',
        status: f.status,
        nextInspectionOn: f.nextInspectionOn?.toISOString() ?? null,
      })) ?? null,
    mail,
    cancelMailIssues,
  };
}
