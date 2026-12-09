import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import Pager from '@/components/admin/Pager';
import { Message } from '@/components/admin/Message';
import { prisma } from '@/lib/prisma';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { parsePeriod } from '../sales/period';
import MovieCombobox from './MovieCombobox';
import {
  BOOKING_STATUS_BADGE,
  BOOKING_STATUS_LABEL,
  getReservationDetail,
  parseReservationSearch,
  reservationQuery,
  searchReservations,
  seatLabel,
} from './queries';

export const metadata: Metadata = { title: '予約一覧' };

const yen = new Intl.NumberFormat('ja-JP');
const PAYMENT_METHOD: Record<string, string> = { CREDIT_CARD: 'クレジットカード', QR: 'QR決済' };
const PAYMENT_STATUS: Record<string, string> = { UNPAID: '未払い', PROCESSING: '処理中', COMPLETED: '支払い済み', FAILED: '失敗', REFUNDED: '返金済み' };

/**
 * 20 予約一覧（運営管理者のみ・閲覧のみ）。
 * 行を押すと、右側に予約の全項目と座席交換の履歴を出す（URL の detail。条件はそのまま保つ）。
 * 売上サマリーからは movieId・from・to を検索条件の初期値にして開く。
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ adminOnly: true });
  const raw = await searchParams;
  const period = parsePeriod(raw.from, raw.to);
  const search = parseReservationSearch(raw, period);
  const detailId = typeof raw.detail === 'string' ? raw.detail : '';

  const [movies, result, detail] = await Promise.all([
    prisma.movie.findMany({ orderBy: { titleJa: 'asc' }, select: { id: true, titleJa: true } }),
    // 期間の開始が終了より後のときは検索せず、E0060 だけを出す
    period.error ? null : searchReservations(search),
    detailId ? getReservationDetail(detailId) : null,
  ]);

  const hrefFor = (page: number) => adminRoutes.reservations() + reservationQuery(search, { page });
  const detailHref = (id: string) => adminRoutes.reservations() + reservationQuery(search, { detail: id });
  const closeHref = adminRoutes.reservations() + reservationQuery(search);
  // 会員詳細へは、今の検索条件（開いている詳細パネルも）を渡し、「予約一覧へ戻る」で同じ表示に戻れるようにする
  const memberHref = (userId: string) =>
    adminRoutes.memberDetail(userId, { from: 'reservations', back: reservationQuery(search, { detail: detailId || undefined }).slice(1) });

  const table = result && (
    <>
      <p className="adm-count">全{result.total}件</p>
      <div className="adm-table-wrap">
        {result.items.length === 0 ? (
          <p className="adm-empty">{msg('I0004', '予約')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>予約番号</th>
                <th>予約日時</th>
                <th>会員名</th>
                <th>作品名</th>
                <th>上映日時</th>
                <th>スクリーン</th>
                <th>座席</th>
                <th className="num">金額</th>
                <th>予約状態</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((r) => (
                <RowLink key={r.id} href={detailHref(r.id)} keepScroll>
                  <td>{r.bookingNumber}</td>
                  <td>{formatDateTime(r.createdAt)}</td>
                  <td>{r.userId ? <Link href={memberHref(r.userId)} className="adm-link">{r.memberName}</Link> : r.memberName}</td>
                  <td>{r.movieTitle}</td>
                  <td>{formatDateTime(r.startTime)}</td>
                  <td>{r.screenName}</td>
                  <td>{r.seats || '—'}</td>
                  <td className="num">{yen.format(r.totalAmount)}円</td>
                  <td>
                    <span className={`adm-badge ${BOOKING_STATUS_BADGE[r.status]}`}>{BOOKING_STATUS_LABEL[r.status]}</span>
                    {r.hasSeatMove && (
                      <>
                        {' '}
                        <span className="adm-badge adm-badge--lightblue">座席交換あり</span>
                      </>
                    )}
                  </td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Pager page={result.page} totalPages={result.totalPages} hrefFor={hrefFor} />
    </>
  );

  return (
    <>
      <PageHeader title="予約一覧" crumbs={[{ label: '売上', href: adminRoutes.sales() }, { label: '予約一覧' }]} />

      <form method="get" action={adminRoutes.reservations()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 220px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={255} defaultValue={search.keyword} placeholder="予約番号・会員名・メールアドレス" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="from">
            上映日（開始）
          </label>
          <input id="from" name="from" type="date" className="adm-input" defaultValue={period.from} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="to">
            上映日（終了）
          </label>
          <input id="to" name="to" type="date" className="adm-input" defaultValue={period.to} />
        </div>
        <div className="adm-field" style={{ minWidth: 220 }}>
          <label className="adm-label" htmlFor="movie-search">
            作品
          </label>
          <MovieCombobox movies={movies.map((m) => ({ id: m.id.toString(), title: m.titleJa }))} defaultMovieId={search.movieId} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="status">
            状態
          </label>
          <select id="status" name="status" className="adm-select" defaultValue={search.status}>
            <option value="">すべて</option>
            {Object.entries(BOOKING_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="adm-actions">
          <button type="submit" className="adm-btn adm-btn--primary">
            検索
          </button>
          <Link href={adminRoutes.reservations()} className="adm-btn">
            クリア
          </Link>
        </div>
      </form>

      {period.error && <Message id="E0060" />}

      {detail ? (
        <div className="adm-two-col">
          <div>{table}</div>
          <aside className="adm-panel" aria-label="予約の詳細">
            <div className="adm-title-row" style={{ marginBottom: 8 }}>
              <h2 className="adm-section-title" style={{ margin: 0 }}>
                予約の詳細
              </h2>
              <Link href={closeHref} className="adm-btn adm-btn--small" scroll={false}>
                閉じる
              </Link>
            </div>
            <dl className="adm-dl">
              <dt>予約番号</dt>
              <dd>{detail.booking.bookingNumber}</dd>
              <dt>予約状態</dt>
              <dd>
                <span className={`adm-badge ${BOOKING_STATUS_BADGE[detail.booking.status]}`}>{BOOKING_STATUS_LABEL[detail.booking.status]}</span>
              </dd>
              <dt>予約日時</dt>
              <dd>{formatDateTime(detail.booking.createdAt)}</dd>
              <dt>会員</dt>
              <dd>
                {detail.booking.user ? (
                  <>
                    <Link href={memberHref(detail.booking.user.id)} className="adm-link">
                      {detail.booking.user.name}
                    </Link>
                    （{detail.booking.user.memberId}）<br />
                    {detail.booking.user.email}
                  </>
                ) : (
                  <>
                    {detail.booking.guestName}（ゲスト）
                    <br />
                    {detail.booking.guestEmail ?? '—'}
                    {detail.booking.guestPhone && (
                      <>
                        <br />
                        {detail.booking.guestPhone}
                      </>
                    )}
                  </>
                )}
              </dd>
              <dt>作品</dt>
              <dd>{detail.booking.screening.movie.titleJa}</dd>
              <dt>上映日時</dt>
              <dd>{formatDateTime(detail.booking.screening.startTime)}</dd>
              <dt>スクリーン</dt>
              <dd>{detail.booking.screening.screen.conceptName}</dd>
              <dt>座席</dt>
              <dd>
                {detail.booking.bookingSeats.length === 0
                  ? '—'
                  : detail.booking.bookingSeats.map((b) => (
                      <div key={b.id.toString()}>
                        {seatLabel(b.seat)}　{b.ticketType.nameJa}　{yen.format(b.unitPrice)}円
                      </div>
                    ))}
              </dd>
              <dt>金額</dt>
              <dd>{yen.format(detail.booking.totalAmount)}円</dd>
              <dt>支払い方法</dt>
              <dd>{detail.booking.paymentMethod ? PAYMENT_METHOD[detail.booking.paymentMethod] : '—'}</dd>
              <dt>支払い状態</dt>
              <dd>{PAYMENT_STATUS[detail.booking.paymentStatus]}</dd>
              <dt>2本目割引</dt>
              <dd>{detail.booking.isSecondMovie ? `あり（1本目の予約番号：${detail.booking.parentBooking?.bookingNumber ?? '—'}）` : 'なし'}</dd>
              <dt>入場</dt>
              <dd>{detail.booking.checkedInAt ? formatDateTime(detail.booking.checkedInAt) : '未入場'}</dd>
              {detail.booking.cancelledAt && (
                <>
                  <dt>キャンセル日時</dt>
                  <dd>{formatDateTime(detail.booking.cancelledAt)}</dd>
                </>
              )}
            </dl>

            <h3 className="adm-section-title">座席交換の履歴</h3>
            {detail.seatMoves.length === 0 ? (
              <p className="adm-muted">{msg('I0006')}</p>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>日時</th>
                      <th>役割</th>
                      <th>座席</th>
                      <th className="num">金額</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.seatMoves.map((m) => (
                      <tr key={m.id}>
                        <td>{formatDateTime(m.at)}</td>
                        <td>{m.role}</td>
                        <td>
                          {m.before} → {m.after}
                        </td>
                        <td className="num">
                          {m.amountLabel} {yen.format(m.amount)}円
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </aside>
        </div>
      ) : (
        table
      )}
    </>
  );
}
