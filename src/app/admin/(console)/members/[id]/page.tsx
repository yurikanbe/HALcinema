import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { formatDate, formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { can } from '@/lib/admin/permissions';
import { BOOKING_STATUS_BADGE, reservationBackHref } from '../../reservations/queries';
import MemberActions from '../MemberActions';
import { MEMBER_STATUS_LABEL, getMemberDetail } from '../queries';

export const metadata: Metadata = { title: '会員詳細' };

const yen = new Intl.NumberFormat('ja-JP');

/** 16 会員詳細（権限が必要） */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdminPage({ permission: 'members.view' });
  const { id } = await params;
  const raw = await searchParams;
  // 予約一覧から来たときは、予約一覧（同じ検索条件）へ戻る。それ以外は会員一覧へ戻る
  const back =
    raw.from === 'reservations'
      ? { label: '予約一覧', button: '予約一覧へ戻る', href: reservationBackHref(raw.back) }
      : { label: '会員', button: '一覧へ戻る', href: adminRoutes.members() };
  const detail = await getMemberDetail(id);
  if (!detail) notFound();
  const { member, favorites, bookings, seatMoves } = detail;

  return (
    <>
      <PageHeader
        title="会員詳細"
        crumbs={[{ label: back.label, href: back.href }, { label: member.name }]}
        actions={
          <>
            <Link href={back.href} className="adm-btn">
              {back.button}
            </Link>
            {can(user, 'members.suspend') && <MemberActions memberId={member.id} memberName={member.name} status={member.status} />}
          </>
        }
      />

      <div className="adm-stack">
        <section className="adm-panel">
          <dl className="adm-dl">
            <dt>会員ID</dt>
            <dd>{member.memberId}</dd>
            <dt>名前</dt>
            <dd>{member.name}</dd>
            <dt>メールアドレス</dt>
            <dd>{member.email}</dd>
            <dt>登録日</dt>
            <dd>{formatDate(member.createdAt)}</dd>
            <dt>最終ログイン日時</dt>
            <dd>{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : '—'}</dd>
            <dt>利用状態</dt>
            <dd>
              <span className={`adm-badge ${member.status === 'ACTIVE' ? 'adm-badge--blue' : 'adm-badge--red'}`}>{MEMBER_STATUS_LABEL[member.status]}</span>
            </dd>
            {member.status === 'SUSPENDED' && (
              <>
                <dt>停止理由</dt>
                <dd style={{ whiteSpace: 'pre-wrap' }}>
                  {member.suspendedReason ?? '—'}
                  {member.suspendedAt && <span className="adm-muted">（{formatDateTime(member.suspendedAt)}）</span>}
                </dd>
              </>
            )}
          </dl>
        </section>

        <section>
          <h2 className="adm-section-title">推し登録</h2>
          {favorites.length === 0 ? (
            <p className="adm-muted">登録はありません</p>
          ) : (
            <div className="adm-chips">
              {favorites.map((f) => (
                <span key={f.id} className="adm-chip adm-chip--plain">
                  {f.name}
                </span>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="adm-section-title">予約履歴</h2>
          <div className="adm-table-wrap">
            {bookings.length === 0 ? (
              <p className="adm-empty">{msg('I0006')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>予約日</th>
                    <th>作品名</th>
                    <th>上映日時</th>
                    <th>スクリーン</th>
                    <th>座席</th>
                    <th className="num">金額</th>
                    <th>予約状態</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td>{formatDate(b.createdAt)}</td>
                      <td>{b.movieTitle}</td>
                      <td>{formatDateTime(b.startTime)}</td>
                      <td>{b.screenName}</td>
                      <td>{b.seats || '—'}</td>
                      <td className="num">{yen.format(b.totalAmount)}円</td>
                      <td>
                        <span className={`adm-badge ${BOOKING_STATUS_BADGE[b.status]}`}>{b.statusLabel}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section>
          <h2 className="adm-section-title">座席交換履歴</h2>
          <div className="adm-table-wrap">
            {seatMoves.length === 0 ? (
              <p className="adm-empty">{msg('I0006')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>交換日時</th>
                    <th>役割</th>
                    <th>交換前 → 交換後</th>
                    <th className="num">交換金額</th>
                  </tr>
                </thead>
                <tbody>
                  {seatMoves.map((m) => (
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
            )}
          </div>
        </section>
      </div>
    </>
  );
}
