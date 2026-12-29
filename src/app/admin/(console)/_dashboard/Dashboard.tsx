import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import RowLink from '@/components/admin/RowLink';
import { formatDate, formatDateTime, formatTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { can } from '@/lib/admin/permissions';
import type { AdminUser } from '@/lib/admin/session';
import { statusOf } from '../facilities/constants';
import { retryFailedMailsAction } from './actions';
import AreaError from './AreaError';
import { KpiAreaSk, TodayShowsSk, TodosSk } from './DashboardSkeleton';
import { loadKpis, loadTodayShows, loadTodos } from './queries';

/** 03 ダッシュボード（領域ごとに順次表示し、失敗した領域だけ E0006 を出す。権限のない項目やボタンは出さない） */
export default function Dashboard({ user }: { user: AdminUser }) {
  const quickLinks = [
    can(user, 'movies.edit') && { href: adminRoutes.movieNew(), label: '映画を登録' },
    can(user, 'schedules.edit') && { href: adminRoutes.scheduleNew(), label: '上映を登録' },
    can(user, 'announcements.manage') && { href: adminRoutes.newsNew(), label: 'お知らせを作成' },
  ].filter((link): link is { href: string; label: string } => !!link);
  return (
    <div className="adm-stack">
      <section aria-label="KPI">
        <Suspense fallback={<KpiAreaSk />}>
          <KpiArea showSales={can(user, 'sales.view')} />
        </Suspense>
      </section>

      <div className="adm-two-col">
        <section>
          <h2 className="adm-section-title">本日の上映</h2>
          <Suspense fallback={<TodayShowsSk />}>
            <TodayShowsArea canEdit={can(user, 'schedules.edit')} />
          </Suspense>
          {quickLinks.length > 0 && (
            <div className="adm-actions" style={{ marginTop: 16 }}>
              {quickLinks.map((link, i) => (
                <Link key={link.href} href={link.href} className={`adm-btn${i === 0 ? ' adm-btn--primary' : ''}`}>
                  {link.label}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="adm-card">
          <h2 className="adm-section-title">要対応</h2>
          <Suspense fallback={<TodosSk />}>
            <TodosArea user={user} />
          </Suspense>
        </section>
      </div>
    </div>
  );
}

/** 領域のデータを読み込む。失敗したら null（呼び出し側で E0006 を出す） */
async function tryLoad<T>(label: string, loader: () => Promise<T>): Promise<T | null> {
  try {
    return await loader();
  } catch (e) {
    console.error(`[dashboard] ${label}の読み込みに失敗しました`, e);
    return null;
  }
}

const yen = new Intl.NumberFormat('ja-JP');

/** KPI の4指標を表示する */
async function KpiArea({ showSales }: { showSales: boolean }) {
  const k = await tryLoad('KPI', () => loadKpis(showSales));
  if (!k) return <AreaError />;
  return (
    <div className="adm-kpis">
      <Kpi label="本日の上映回数" value={yen.format(k.todayShows)} />
      <Kpi label="本日の予約数" value={yen.format(k.todayReservations)} />
      {k.monthSales !== null && <Kpi label="今月の売上" value={`${yen.format(k.monthSales)}円`} />}
      <Kpi label="今月の新規会員数" value={yen.format(k.monthNewMembers)} />
    </div>
  );
}

/** 本日の上映一覧を表示する（編集できる人だけ、行から上映の編集を開ける） */
async function TodayShowsArea({ canEdit }: { canEdit: boolean }) {
  const rows = await tryLoad('本日の上映', loadTodayShows);
  if (!rows) return <AreaError />;
  if (rows.length === 0)
    return (
      <div className="adm-table-wrap">
        <p className="adm-empty">{msg('I0003')}</p>
      </div>
    );
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>開始時刻</th>
            <th>作品名</th>
            <th>スクリーン</th>
            <th className="num">予約率</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const cells = (
              <>
                <td>{formatTime(new Date(r.startTime))}</td>
                <td>
                  {r.movieTitle} {r.status === 'CANCELLED' && <span className="adm-badge adm-badge--red">中止</span>}
                </td>
                <td>{r.screenName}</td>
                <td className="num">{r.reserveRate}%</td>
              </>
            );
            return canEdit ? (
              <RowLink key={r.id} href={adminRoutes.scheduleEdit(r.id)} focusable>
                {cells}
              </RowLink>
            ) : (
              <tr key={r.id}>{cells}</tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 要対応の一覧を表示する（権限のある項目だけ） */
async function TodosArea({ user }: { user: AdminUser }) {
  const t = await tryLoad('要対応', () => loadTodos(user));
  if (!t) return <AreaError />;
  const total =
    (t.unscheduledMovies?.length ?? 0) + (t.pendingNews?.length ?? 0) + (t.facilityAlerts?.length ?? 0) + (t.mail?.failed ?? 0) + (t.mail?.pending ?? 0) + (t.cancelMailIssues?.length ?? 0);
  if (total === 0) return <p className="adm-muted">{msg('I0003')}</p>;
  return (
    <div className="adm-stack" style={{ gap: 14 }}>
      {t.unscheduledMovies && (
        <TodoGroup label="公開日間近で上映枠が未登録の映画" count={t.unscheduledMovies.length}>
          {t.unscheduledMovies.map((m) => (
            <li key={m.id}>
              <Link className="adm-link" href={adminRoutes.movieDetail(m.id)}>
                {m.title}
              </Link>
              <span className="adm-muted">（公開日 {formatDate(m.releaseDate ? new Date(m.releaseDate) : null)}）</span>
            </li>
          ))}
        </TodoGroup>
      )}
      {t.pendingNews && (
        <TodoGroup label="配信待ちのお知らせ" count={t.pendingNews.length}>
          {t.pendingNews.map((n) => (
            <li key={n.id}>
              <Link className="adm-link" href={adminRoutes.newsEdit(n.id)}>
                {n.title}
              </Link>
              {n.scheduledAt && <span className="adm-muted">（{formatDateTime(new Date(n.scheduledAt))}）</span>}
            </li>
          ))}
        </TodoGroup>
      )}
      {t.facilityAlerts && (
        <TodoGroup label="故障・点検中・点検期限切れの設備" count={t.facilityAlerts.length}>
          {t.facilityAlerts.map((f) => {
            const status = statusOf(f.status);
            return (
              <li key={f.id}>
                <Link className="adm-link" href={adminRoutes.facilityDetail(f.id)}>
                  {f.name}
                </Link>
                <span className="adm-muted">（{f.place}）</span>{' '}
                {f.status === 'OPERATIONAL' ? (
                  <span className="adm-badge adm-badge--orange">点検期限 {formatDate(f.nextInspectionOn ? new Date(f.nextInspectionOn) : null)}</span>
                ) : (
                  <span className={`adm-badge ${status.badge}`}>{status.label}</span>
                )}
              </li>
            );
          })}
        </TodoGroup>
      )}
      {t.cancelMailIssues && t.cancelMailIssues.length > 0 && (
        <TodoGroup label="上映中止のお知らせメールが届いていない予約" count={t.cancelMailIssues.length}>
          {t.cancelMailIssues.map((c, i) => (
            <li key={`${c.bookingNumber}-${i}`}>
              予約番号 {c.bookingNumber}
              <span className="adm-muted">（{c.screening}）</span>{' '}
              {c.failed ? (
                <span className="adm-badge adm-badge--red">送信できませんでした</span>
              ) : (
                <span className="adm-badge adm-badge--orange">{`送り直し中（${c.attempts}回失敗）`}</span>
              )}
            </li>
          ))}
          <li className="adm-hint" style={{ listStyle: 'none' }}>
            上映が近い場合は、自動の送り直しを待たずに、電話などでお客様に知らせてください。
          </li>
        </TodoGroup>
      )}
      {t.mail && (t.mail.failed > 0 || t.mail.pending > 0) && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span>メールの送信状況</span>
            <span style={{ color: 'var(--adm-blue)', whiteSpace: 'nowrap' }}>
              送信待ち {t.mail.pending}件・送信できなかった {t.mail.failed}件
            </span>
          </div>
          <p className="adm-hint" style={{ margin: '6px 0 0' }}>
            一斉に送るメールは、一度に送る数を絞って順に送ります。送れなかったものは時間をおいて自動で送り直します。
          </p>
          {t.mail.failed > 0 && (
            <form action={retryFailedMailsAction} style={{ marginTop: 8 }}>
              <button type="submit" className="adm-btn">
                送信できなかったメールを送り直す
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

/** KPI を1つ表示する */
function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="adm-kpi">
      <div className="adm-kpi__label">{label}</div>
      <div className="adm-kpi__value">{value}</div>
    </div>
  );
}

/** 要対応の1項目（件数つき）を表示する */
function TodoGroup({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span>{label}</span>
        <span style={{ color: 'var(--adm-blue)', whiteSpace: 'nowrap' }}>{count}件</span>
      </div>
      {count > 0 && <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>{children}</ul>}
    </div>
  );
}
