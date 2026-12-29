import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { mailProgressByRef } from '@/lib/mail/queue';
import { deliverDueAnnouncements } from '../delivery';
import { STATUS_BADGE, STATUS_LABEL, STATUS_TABS, listAnnouncements } from '../queries';
import { TARGET_LABEL } from '../validation';

export const metadata: Metadata = { title: 'お知らせ一覧' };

/** 17 お知らせ一覧。表示の最初に、時刻が来た予約配信を配信する */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'announcements.manage' });
  const raw = await searchParams;
  const tab = STATUS_TABS.find((t) => t.value === raw.status)?.value ?? '';

  await deliverDueAnnouncements().catch((e) => console.error('[news] 予約配信の実行に失敗しました', e));
  const rows = await listAnnouncements(tab);
  // 配信済みのお知らせのメールの送信状況（少しずつ送るので、送り終わるまで件数が増えていく）
  const progress = await mailProgressByRef('announcement', rows.filter((r) => r.status === 'SENT').map((r) => r.id));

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
                <th>メール</th>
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
                  <td>
                    <MailProgressCell progress={progress.get(r.id)} />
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

/** メールの送信状況（送信済み / 全体。送れなかったものがあれば赤で出す） */
function MailProgressCell({ progress }: { progress?: { total: number; sent: number; failed: number } }) {
  if (!progress || progress.total === 0) return <>—</>;
  if (progress.failed > 0) return <span className="adm-badge adm-badge--red">{`送信 ${progress.sent}/${progress.total}・失敗 ${progress.failed}`}</span>;
  if (progress.sent < progress.total) return <span className="adm-badge adm-badge--orange">{`送信中 ${progress.sent}/${progress.total}`}</span>;
  return <span className="adm-muted">{`送信済み ${progress.total}件`}</span>;
}
