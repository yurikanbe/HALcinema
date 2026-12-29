import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PageHeader from '@/components/admin/PageHeader';
import { formatDate, formatDateTime, jstDbDate, toDateInputValue } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { can } from '@/lib/admin/permissions';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { categoryLabel, logKindLabel, statusOf } from '../../constants';
import LogForm from '../../LogForm';
import { getFacility } from '../../queries';
import { inspectionDue } from '../../validation';

export const metadata: Metadata = { title: '設備詳細' };

/** 31 設備詳細。点検・修理・故障の記録を新しい順に出し、権限があればその場で記録できる */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAdminPage({ permission: 'facilities.view' });
  const { id } = await params;
  const facility = await getFacility(id);
  if (!facility) notFound();
  const status = statusOf(facility.status);
  const due = inspectionDue(facility.nextInspectionOn);

  return (
    <>
      <PageHeader
        title="設備詳細"
        crumbs={[{ label: '設備', href: adminRoutes.facilities() }, { label: facility.name }]}
        actions={
          <>
            <Link href={adminRoutes.facilities()} className="adm-btn">
              一覧へ戻る
            </Link>
            {can(user, 'facilities.edit') && (
              <Link href={adminRoutes.facilityEdit(id)} className="adm-btn adm-btn--primary">
                編集
              </Link>
            )}
          </>
        }
      />

      <div className="adm-stack">
        <section className="adm-panel">
          <dl className="adm-dl">
            <dt>設備名</dt>
            <dd>{facility.name}</dd>
            <dt>種類</dt>
            <dd>{categoryLabel(facility.category)}</dd>
            <dt>場所</dt>
            <dd>
              {facility.screen?.conceptName ?? '共用部'}
              {facility.location && `（${facility.location}）`}
            </dd>
            <dt>メーカー・型番</dt>
            <dd>{[facility.manufacturer, facility.modelNumber].filter(Boolean).join(' / ') || '—'}</dd>
            <dt>状態</dt>
            <dd>
              <span className={`adm-badge ${status.badge}`}>{status.label}</span>
            </dd>
            <dt>設置日</dt>
            <dd>{formatDate(facility.installedOn)}</dd>
            <dt>点検の間隔</dt>
            <dd>{facility.inspectionIntervalDays ? `${facility.inspectionIntervalDays}日ごと` : '—'}</dd>
            <dt>前回の点検日</dt>
            <dd>{formatDate(facility.lastInspectedOn)}</dd>
            <dt>次の点検日</dt>
            <dd>
              {formatDate(facility.nextInspectionOn)}{' '}
              {due === 'overdue' && <span className="adm-badge adm-badge--red">期限切れ</span>}
              {due === 'soon' && <span className="adm-badge adm-badge--orange">間近</span>}
            </dd>
            <dt>メモ</dt>
            <dd style={{ whiteSpace: 'pre-wrap' }}>{facility.note || '—'}</dd>
          </dl>
        </section>

        {can(user, 'facilities.inspect') && (
          <LogForm facilityId={id} currentStatus={facility.status} today={toDateInputValue(jstDbDate(0))} />
        )}

        <section>
          <h2 className="adm-section-title">点検・故障の記録</h2>
          <div className="adm-table-wrap">
            {facility.logs.length === 0 ? (
              <p className="adm-empty">{msg('I0006')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>実施日</th>
                    <th>種類</th>
                    <th>内容</th>
                    <th>記録後の状態</th>
                    <th>記録した人</th>
                  </tr>
                </thead>
                <tbody>
                  {facility.logs.map((log) => {
                    const after = statusOf(log.statusAfter);
                    return (
                      <tr key={log.id.toString()}>
                        <td>{formatDate(log.performedOn)}</td>
                        <td>{logKindLabel(log.kind)}</td>
                        <td style={{ whiteSpace: 'pre-wrap' }}>{log.summary}</td>
                        <td>
                          <span className={`adm-badge ${after.badge}`}>{after.label}</span>
                        </td>
                        <td>
                          {log.actorName}
                          <div className="adm-muted" style={{ fontSize: 12 }}>
                            {formatDateTime(log.createdAt)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
