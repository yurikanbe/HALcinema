import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import RowLink from '@/components/admin/RowLink';
import { formatDate, formatDateTime, formatTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import AreaError from './AreaError';
import { KpiAreaSk, TodayShowsSk, TodosSk } from './DashboardSkeleton';
import { loadKpis, loadTodayShows, loadTodos } from './queries';

/** 03 ダッシュボード（領域ごとに順次表示し、失敗した領域だけ E0006 を出す） */
export default function Dashboard({ role }: { role: 'ADMIN' | 'STAFF' }) {
  return (
    <div className="adm-stack">
      <section aria-label="KPI">
        <Suspense fallback={<KpiAreaSk />}>
          <KpiArea role={role} />
        </Suspense>
      </section>

      <div className="adm-two-col">
        <section>
          <h2 className="adm-section-title">本日の上映</h2>
          <Suspense fallback={<TodayShowsSk />}>
            <TodayShowsArea />
          </Suspense>
          <div className="adm-actions" style={{ marginTop: 16 }}>
            <Link href={adminRoutes.movieNew()} className="adm-btn adm-btn--primary">
              映画を登録
            </Link>
            <Link href={adminRoutes.scheduleNew()} className="adm-btn">
              上映を登録
            </Link>
            <Link href={adminRoutes.newsNew()} className="adm-btn">
              お知らせを作成
            </Link>
          </div>
        </section>

        <section className="adm-card">
          <h2 className="adm-section-title">要対応</h2>
          <Suspense fallback={<TodosSk />}>
            <TodosArea />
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
async function KpiArea({ role }: { role: 'ADMIN' | 'STAFF' }) {
  const k = await tryLoad('KPI', () => loadKpis(role));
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

/** 本日の上映一覧を表示する */
async function TodayShowsArea() {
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
          {rows.map((r) => (
            <RowLink key={r.id} href={adminRoutes.scheduleEdit(r.id)} focusable>
              <td>{formatTime(new Date(r.startTime))}</td>
              <td>
                {r.movieTitle} {r.status === 'CANCELLED' && <span className="adm-badge adm-badge--red">中止</span>}
              </td>
              <td>{r.screenName}</td>
              <td className="num">{r.reserveRate}%</td>
            </RowLink>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 要対応の一覧を表示する */
async function TodosArea() {
  const t = await tryLoad('要対応', loadTodos);
  if (!t) return <AreaError />;
  if (t.unscheduledMovies.length + t.pendingNews.length === 0) return <p className="adm-muted">{msg('I0003')}</p>;
  return (
    <div className="adm-stack" style={{ gap: 14 }}>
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
