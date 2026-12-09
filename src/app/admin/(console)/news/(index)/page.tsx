import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { deliverDueAnnouncements } from '../delivery';
import { STATUS_BADGE, STATUS_LABEL, STATUS_TABS, listAnnouncements } from '../queries';
import { TARGET_LABEL } from '../validation';

export const metadata: Metadata = { title: 'お知らせ一覧' };

/** 17 お知らせ一覧。表示の最初に、時刻が来た予約配信を配信する */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const raw = await searchParams;
  const tab = STATUS_TABS.find((t) => t.value === raw.status)?.value ?? '';

  await deliverDueAnnouncements().catch((e) => console.error('[news] 予約配信の実行に失敗しました', e));
  const rows = await listAnnouncements(tab);

  return (
    <>
      <PageHeader
        title="お知らせ一覧"
        crumbs={[{ label: 'お知らせ' }]}
        actions={
          <Link href={adminRoutes.newsNew()} className="adm-btn adm-btn--primary">
            新規作成
          </Link>
        }
      />

      <nav className="adm-actions" style={{ marginBottom: 14 }} aria-label="状態">
        {STATUS_TABS.map((t) => (
          <Link
            key={t.value}
            href={t.value ? `${adminRoutes.news()}?status=${t.value}` : adminRoutes.news()}
            className={`adm-btn${t.value === tab ? ' adm-btn--primary' : ''}`}
            aria-current={t.value === tab ? 'page' : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0007')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>タイトル</th>
                <th>配信対象</th>
                <th>配信日時</th>
                <th>状態</th>
                <th>作成者</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <RowLink key={r.id} href={adminRoutes.newsEdit(r.id)}>
                  <td>{r.title || '（無題）'}</td>
                  <td>
                    {TARGET_LABEL[r.target]}
                    {r.targetName && <span className="adm-muted">（{r.targetName}）</span>}
                  </td>
                  <td>{r.at ? formatDateTime(r.at) : '—'}</td>
                  <td>
                    <span className={`adm-badge ${STATUS_BADGE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  </td>
                  <td>{r.authorName}</td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
