'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Message } from '@/components/admin/Message';
import { formatDate, formatDateTime, formatTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { loadKpis, loadTodayShows, loadTodos, type KpiData, type TodayShow, type TodoData } from './actions';

type AreaState<T> = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: T };

/** 領域ごとに読み込み、失敗した領域だけ E0006 と再読み込みボタンを出す */
function useArea<T>(loader: () => Promise<T>) {
  const [state, setState] = useState<AreaState<T>>({ status: 'loading' });
  const load = useCallback(() => {
    setState({ status: 'loading' });
    loader()
      .then((data) => setState({ status: 'ok', data }))
      .catch(() => setState({ status: 'error' }));
  }, [loader]);
  useEffect(load, [load]);
  return [state, load] as const;
}

function AreaFrame<T>({ state, reload, children }: { state: AreaState<T>; reload: () => void; children: (data: T) => ReactNode }) {
  if (state.status === 'loading') return <p className="adm-muted">読み込み中…</p>;
  if (state.status === 'error')
    return (
      <div>
        <Message id="E0006" />
        <button type="button" className="adm-btn adm-btn--small" onClick={reload}>
          再読み込み
        </button>
      </div>
    );
  return <>{children(state.data)}</>;
}

const yen = new Intl.NumberFormat('ja-JP');

export default function Dashboard() {
  const router = useRouter();
  const [kpis, reloadKpis] = useArea<KpiData>(loadKpis);
  const [shows, reloadShows] = useArea<TodayShow[]>(loadTodayShows);
  const [todos, reloadTodos] = useArea<TodoData>(loadTodos);

  return (
    <div className="adm-stack">
      <section aria-label="KPI">
        <AreaFrame state={kpis} reload={reloadKpis}>
          {(k) => (
            <div className="adm-kpis">
              <Kpi label="本日の上映回数" value={yen.format(k.todayShows)} />
              <Kpi label="本日の予約数" value={yen.format(k.todayReservations)} />
              {k.monthSales !== null && <Kpi label="今月の売上" value={`${yen.format(k.monthSales)}円`} />}
              <Kpi label="今月の新規会員数" value={yen.format(k.monthNewMembers)} />
            </div>
          )}
        </AreaFrame>
      </section>

      <div className="adm-two-col">
        <section>
          <h2 className="adm-section-title">本日の上映</h2>
          <AreaFrame state={shows} reload={reloadShows}>
            {(rows) =>
              rows.length === 0 ? (
                <div className="adm-table-wrap">
                  <p className="adm-empty">{msg('I0003')}</p>
                </div>
              ) : (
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
                        <tr
                          key={r.id}
                          className="is-link"
                          tabIndex={0}
                          onClick={() => router.push(adminRoutes.scheduleEdit(r.id))}
                          onKeyDown={(e) => e.key === 'Enter' && router.push(adminRoutes.scheduleEdit(r.id))}
                        >
                          <td>{formatTime(new Date(r.startTime))}</td>
                          <td>
                            {r.movieTitle} {r.status === 'CANCELLED' && <span className="adm-badge adm-badge--red">中止</span>}
                          </td>
                          <td>{r.screenName}</td>
                          <td className="num">{r.reserveRate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </AreaFrame>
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
          <AreaFrame state={todos} reload={reloadTodos}>
            {(t) =>
              t.unscheduledMovies.length + t.pendingNews.length === 0 ? (
                <p className="adm-muted">{msg('I0003')}</p>
              ) : (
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
              )
            }
          </AreaFrame>
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="adm-kpi">
      <div className="adm-kpi__label">{label}</div>
      <div className="adm-kpi__value">{value}</div>
    </div>
  );
}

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
