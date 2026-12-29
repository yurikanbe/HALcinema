import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import BarChart from './BarChart';
import HBarChart from './HBarChart';
import { daysBetween, parsePeriod, presets } from './period';
import { getSalesSummary, type SalesSummary } from './summary';

export const metadata: Metadata = { title: '売上サマリー' };

const yen = new Intl.NumberFormat('ja-JP');
/** 集計できる期間の上限（日数）。誤入力で重くならないようにする */
const MAX_DAYS = 800;

/** 19 売上サマリー（権限が必要）。チケットは上映日、館内フードは注文日で数える */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'sales.view' });
  const raw = await searchParams;
  const p = presets();

  // 既定は「今月の初日〜今日」。片方だけ入っているときは、もう片方を既定で補う
  const parsed = parsePeriod(raw.from, raw.to);
  const period = { ...parsed, from: parsed.from || p.month.from, to: parsed.to || p.month.to };
  const error = period.from > period.to ? ('E0060' as const) : null;
  const tooLong = !error && daysBetween(period.from, period.to) > MAX_DAYS;
  const summary = !error && !tooLong ? await getSalesSummary(period.from, period.to) : null;

  /** 期間を指定した売上画面のリンク先 */
  const query = (from: string, to: string) => `${adminRoutes.sales()}?from=${from}&to=${to}`;
  const top10 = summary?.byMovie.slice(0, 10) ?? [];

  return (
    <>
      <PageHeader
        title="売上サマリー"
        crumbs={[{ label: '売上' }]}
        actions={
          summary && (
            <a className="adm-btn" href={`${adminRoutes.sales()}/csv?from=${period.from}&to=${period.to}`}>
              CSV出力
            </a>
          )
        }
      />

      <form method="get" action={adminRoutes.sales()} className="adm-search">
        <div className="adm-field">
          <label className="adm-label" htmlFor="from">
            開始日
          </label>
          <input id="from" name="from" type="date" className="adm-input" defaultValue={period.from} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="to">
            終了日
          </label>
          <input id="to" name="to" type="date" className="adm-input" defaultValue={period.to} />
        </div>
        <button type="submit" className="adm-btn adm-btn--primary">
          表示
        </button>
        <div className="adm-actions">
          <Link href={query(p.today.from, p.today.to)} className="adm-btn">
            今日
          </Link>
          <Link href={query(p.week.from, p.week.to)} className="adm-btn">
            今週
          </Link>
          <Link href={query(p.month.from, p.month.to)} className="adm-btn">
            今月
          </Link>
        </div>
      </form>

      {error && <Message id="E0060" />}
      {tooLong && <Message kind="error" text={msg('E0003', '期間')} />}

      {summary && (
        <div className="adm-stack">
          <section className="adm-kpis" aria-label="KPI">
            <Kpi label="総売上" value={`${yen.format(summary.kpi.totalSales)}円`} />
            <Kpi label="予約件数" value={`${yen.format(summary.kpi.bookingCount)}件`} />
            <Kpi label="座席交換の追加料金" value={`${yen.format(summary.kpi.seatMoveFee)}円`} />
            <Kpi label="キャッシュバック" value={`${yen.format(summary.kpi.seatMoveCashback)}円`} />
            <Kpi label="差引" value={`${yen.format(summary.kpi.net)}円`} />
          </section>

          <section>
            <h2 className="adm-section-title">{summary.weekly ? '週別売上' : '日別売上'}</h2>
            {summary.hasData ? (
              <div className="adm-panel">
                <BarChart data={summary.daily} unit={summary.weekly ? '週' : '日'} />
              </div>
            ) : (
              <p className="adm-empty">{msg('I0008')}</p>
            )}
          </section>

          <section>
            <h2 className="adm-section-title">作品別売上（上位10本）</h2>
            <div className="adm-table-wrap">
              {top10.length === 0 ? (
                <p className="adm-empty">{msg('I0008')}</p>
              ) : (
                <>
                  <div className="adm-panel">
                    <HBarChart
                      label="作品別売上（上位10本）の横棒グラフ"
                      data={top10.map((m) => ({ label: m.title, value: m.sales, note: `${yen.format(m.count)}件` }))}
                    />
                  </div>
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th className="num">順位</th>
                        <th>作品名</th>
                        <th className="num">予約件数</th>
                        <th className="num">売上</th>
                      </tr>
                    </thead>
                    <tbody>
                      {top10.map((m, i) => (
                        <RowLink key={m.movieId} href={adminRoutes.reservations({ movieId: m.movieId, from: period.from, to: period.to })}>
                          <td className="num">{i + 1}</td>
                          <td>{m.title}</td>
                          <td className="num">{yen.format(m.count)}</td>
                          <td className="num">{yen.format(m.sales)}円</td>
                        </RowLink>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </section>

          <section>
            <h2 className="adm-section-title">シアター別売上</h2>
            <div className="adm-table-wrap">
              {!summary.hasData ? (
                <p className="adm-empty">{msg('I0008')}</p>
              ) : (
                <>
                  <div className="adm-panel">
                    <HBarChart
                      label="シアター別売上の横棒グラフ"
                      data={summary.byScreenType.map((t) => ({ label: `${t.type} Theater`, value: t.sales, note: `${t.share}%` }))}
                    />
                  </div>
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>シアター</th>
                        <th className="num">予約件数</th>
                        <th className="num">売上</th>
                        <th className="num">売上の割合</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.byScreenType.map((t) => (
                        <tr key={t.type}>
                          <td>{t.type} Theater</td>
                          <td className="num">{yen.format(t.count)}</td>
                          <td className="num">{yen.format(t.sales)}円</td>
                          <td className="num">{t.share}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </section>

          <FoodSection food={summary.food} />
        </div>
      )}
    </>
  );
}

/** 館内フードの売上（注文日で数える） */
function FoodSection({ food }: { food: SalesSummary['food'] }) {
  const top10 = food.byProduct.slice(0, 10);
  return (
    <section>
      <h2 className="adm-section-title">館内フード売上</h2>
      <p className="adm-hint">館内フードは注文日で数えます（取り消した注文は除きます）。チケットの総売上には含みません。</p>
      <div className="adm-stack">
        <div className="adm-kpis" aria-label="館内フードのKPI">
          <Kpi label="フード売上" value={`${yen.format(food.totalSales)}円`} />
          <Kpi label="注文件数" value={`${yen.format(food.orderCount)}件`} />
        </div>
        {food.orderCount === 0 ? (
          <p className="adm-empty">{msg('I0008')}</p>
        ) : (
          <div className="adm-table-wrap">
            <div className="adm-panel">
              <HBarChart
                label="館内フードの種類別売上の横棒グラフ"
                data={food.byCategory.map((c) => ({ label: c.category, value: c.sales, note: `${yen.format(c.quantity)}個` }))}
              />
            </div>
            <table className="adm-table">
              <thead>
                <tr>
                  <th className="num">順位</th>
                  <th>商品名</th>
                  <th>種類</th>
                  <th className="num">数量</th>
                  <th className="num">売上</th>
                </tr>
              </thead>
              <tbody>
                {top10.map((p, i) => (
                  <tr key={p.productId}>
                    <td className="num">{i + 1}</td>
                    <td>{p.name}</td>
                    <td>{p.category}</td>
                    <td className="num">{yen.format(p.quantity)}</td>
                    <td className="num">{yen.format(p.sales)}円</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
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
