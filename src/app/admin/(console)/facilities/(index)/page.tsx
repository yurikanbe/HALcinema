import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import RowLink from '@/components/admin/RowLink';
import { formatDate } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { can } from '@/lib/admin/permissions';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { categoryLabel, FACILITY_CATEGORIES, FACILITY_STATUSES, statusOf } from '../constants';
import { countFacilitiesByStatus, listScreenOptions, parseFacilitySearch, searchFacilities } from '../queries';
import { inspectionDue } from '../validation';

export const metadata: Metadata = { title: '設備一覧' };

/** 29 設備一覧。場所・種類・状態・点検期限で絞り込む（条件は URL に持つ） */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireAdminPage({ permission: 'facilities.view' });
  const search = parseFacilitySearch(await searchParams);
  const [rows, counts, screens] = await Promise.all([searchFacilities(search), countFacilitiesByStatus(), listScreenOptions()]);

  return (
    <>
      <PageHeader
        title="設備一覧"
        crumbs={[{ label: '設備' }]}
        actions={
          can(user, 'facilities.edit') && (
            <Link href={adminRoutes.facilityNew()} className="adm-btn adm-btn--primary">
              新規登録
            </Link>
          )
        }
      />

      <p className="adm-count">
        全{counts.OPERATIONAL + counts.MAINTENANCE + counts.BROKEN}件（正常 {counts.OPERATIONAL}件・点検・修理中 {counts.MAINTENANCE}件・故障 {counts.BROKEN}件）
      </p>

      <form method="get" action={adminRoutes.facilities()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 200px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={100} defaultValue={search.keyword} placeholder="設備名・メーカー・型番・設置場所" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="place">
            場所
          </label>
          <select id="place" name="place" className="adm-select" defaultValue={search.place}>
            <option value="">すべて</option>
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="common">共用部</option>
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="category">
            種類
          </label>
          <select id="category" name="category" className="adm-select" defaultValue={search.category}>
            <option value="">すべて</option>
            {FACILITY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="status">
            状態
          </label>
          <select id="status" name="status" className="adm-select" defaultValue={search.status}>
            <option value="">すべて</option>
            {FACILITY_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="due">
            点検期限
          </label>
          <select id="due" name="due" className="adm-select" defaultValue={search.due}>
            <option value="">すべて</option>
            <option value="overdue">期限切れ</option>
            <option value="soon">14日以内</option>
          </select>
        </div>
        <button type="submit" className="adm-btn adm-btn--primary">
          検索
        </button>
        <Link href={adminRoutes.facilities()} className="adm-btn">
          クリア
        </Link>
      </form>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0004', '設備')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>設備名</th>
                <th>種類</th>
                <th>場所</th>
                <th>型番</th>
                <th>次の点検日</th>
                <th>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const status = statusOf(f.status);
                const due = inspectionDue(f.nextInspectionOn);
                return (
                  <RowLink key={f.id.toString()} href={adminRoutes.facilityDetail(f.id)}>
                    <td>{f.name}</td>
                    <td>{categoryLabel(f.category)}</td>
                    <td>
                      {f.screen?.conceptName ?? '共用部'}
                      {f.location && <span className="adm-muted">（{f.location}）</span>}
                    </td>
                    <td>{f.modelNumber || '—'}</td>
                    <td>
                      {formatDate(f.nextInspectionOn)}{' '}
                      {due === 'overdue' && <span className="adm-badge adm-badge--red">期限切れ</span>}
                      {due === 'soon' && <span className="adm-badge adm-badge--orange">間近</span>}
                    </td>
                    <td>
                      <span className={`adm-badge ${status.badge}`}>{status.label}</span>
                    </td>
                  </RowLink>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
