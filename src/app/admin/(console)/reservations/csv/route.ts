import { getAdminUser } from '@/lib/admin/session';
import { can } from '@/lib/admin/permissions';
import { formatDateTime } from '@/lib/admin/dates';
import { csvResponse, toCsv, type CsvValue } from '@/lib/admin/csv';
import { jstDateString } from '../../schedules/time';
import { parsePeriod } from '../../sales/period';
import {
  BOOKING_STATUS_LABEL,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  listReservationsForCsv,
  parseReservationSearch,
  seatLabel,
} from '../queries';

/** 予約一覧の CSV（今の検索条件に合う予約をすべて。新しい順）。売上を見る権限が必要 */
export async function GET(request: Request) {
  // 先頭で権限チェック（お客様の個人情報を含むため、売上を見る権限がある人だけがダウンロードできる）
  const user = await getAdminUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!can(user, 'sales.view')) return new Response('Forbidden', { status: 403 });

  const raw = Object.fromEntries(new URL(request.url).searchParams);
  const period = parsePeriod(raw.from, raw.to);
  if (period.error) return new Response('Bad Request', { status: 400 });
  const rows = await listReservationsForCsv(parseReservationSearch(raw, period));

  const header = [
    '予約番号',
    '予約日時',
    '区分',
    '会員ID',
    '氏名',
    'メールアドレス',
    '電話番号',
    '作品名',
    '上映日時',
    'スクリーン',
    '座席',
    '券種',
    '枚数',
    '金額（円）',
    '予約状態',
    '支払い状態',
    '支払い方法',
    '入場日時',
    'キャンセル日時',
  ];
  const body: CsvValue[][] = rows.map((r) => [
    r.bookingNumber,
    formatDateTime(r.createdAt),
    r.user ? '会員' : 'ゲスト',
    r.user?.memberId ?? '',
    r.user?.name ?? r.guestName ?? '',
    r.user?.email ?? r.guestEmail ?? '',
    r.user ? '' : (r.guestPhone ?? ''),
    r.screening.movie.titleJa,
    formatDateTime(r.screening.startTime),
    r.screening.screen.conceptName,
    r.bookingSeats.map((b) => seatLabel(b.seat)).join(' '),
    r.bookingSeats.map((b) => b.ticketType.nameJa).join(' '),
    r.bookingSeats.length,
    r.totalAmount,
    BOOKING_STATUS_LABEL[r.status],
    PAYMENT_STATUS[r.paymentStatus] ?? r.paymentStatus,
    r.paymentMethod ? (PAYMENT_METHOD[r.paymentMethod] ?? r.paymentMethod) : '',
    r.checkedInAt ? formatDateTime(r.checkedInAt) : '',
    r.cancelledAt ? formatDateTime(r.cancelledAt) : '',
  ]);

  return csvResponse(toCsv([header, ...body]), `reservations_${jstDateString(new Date())}.csv`);
}
