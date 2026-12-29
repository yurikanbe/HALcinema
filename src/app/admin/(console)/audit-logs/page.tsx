import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import Pager from '@/components/admin/Pager';
import { Message } from '@/components/admin/Message';
import { AUDIT_ACTION_BADGE, AUDIT_ACTION_GROUPS, AUDIT_ACTION_LABEL } from '@/lib/admin/auditLog';
import { ADMIN_ROLE_LABEL } from '@/lib/admin/constants';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { parsePeriod } from '../sales/period';
import { auditQuery, parseAuditSearch, searchAuditLogs } from './queries';

export const metadata: Metadata = { title: '操作履歴' };

/** 28 操作履歴（権限が必要。誰がいつ何を変えたか） */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'auditLogs.view' });
  const raw = await searchParams;
  const period = parsePeriod(raw.from, raw.to);
  const search = parseAuditSearch(raw, period);
  const result = period.error ? null : await searchAuditLogs(search);

  /** 指定ページへのリンク先 */
  const hrefFor = (page: number) => adminRoutes.auditLogs() + auditQuery(search, page);

  return (
    <>
      <PageHeader title="操作履歴" crumbs={[{ label: '操作履歴' }]} />

      <form method="get" action={adminRoutes.auditLogs()} className="adm-search">
        <div className="adm-field">
          <label className="adm-label" htmlFor="action">
            操作
          </label>
          <select id="action" name="action" className="adm-select" defaultValue={search.action}>
            <option value="">すべて</option>
            {AUDIT_ACTION_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.actions.map((action) => (
                  <option key={action} value={action}>
                    {AUDIT_ACTION_LABEL[action]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="from">
            操作日（開始）
          </label>
          <input id="from" name="from" type="date" className="adm-input" defaultValue={period.from} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="to">
            操作日（終了）
          </label>
          <input id="to" name="to" type="date" className="adm-input" defaultValue={period.to} />
        </div>
        <div className="adm-actions">
          <button type="submit" className="adm-btn adm-btn--primary">
            検索
          </button>
          <Link href={adminRoutes.auditLogs()} className="adm-btn">
            クリア
          </Link>
        </div>
      </form>

      {period.error && <Message id="E0060" />}

      {result && (
        <>
          <p className="adm-count">全{result.total}件</p>
          <div className="adm-table-wrap">
            {result.items.length === 0 ? (
              <p className="adm-empty">{msg('I0006')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>日時</th>
                    <th>操作した人</th>
                    <th>操作</th>
                    <th>内容</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((log) => (
                    <tr key={log.id.toString()}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {log.actorName}
                        {log.actor ? (
                          <span className="adm-muted">（{ADMIN_ROLE_LABEL[log.actor.role] ?? log.actor.role}）</span>
                        ) : (
                          <span className="adm-muted">（削除済み）</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`adm-badge ${AUDIT_ACTION_BADGE[log.action]}`}>{AUDIT_ACTION_LABEL[log.action]}</span>
                      </td>
                      <td>{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <Pager page={result.page} totalPages={result.totalPages} hrefFor={hrefFor} />
        </>
      )}
    </>
  );
}
