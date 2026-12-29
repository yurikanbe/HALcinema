import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import RowLink from '@/components/admin/RowLink';
import { prisma } from '@/lib/prisma';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { SITE_NEWS_CATEGORIES } from '../validation';

export const metadata: Metadata = { title: 'サイトのお知らせ' };

/** 公開状態の表示名と色 */
function statusOf(publishedAt: Date | null, now: Date) {
  if (!publishedAt) return { label: '下書き', badge: 'adm-badge--gray' };
  if (publishedAt > now) return { label: '公開予約', badge: 'adm-badge--orange' };
  return { label: '公開中', badge: 'adm-badge--green' };
}

/** 25 サイトのお知らせ一覧（下書きを先に、あとは公開日時の新しい順） */
export default async function Page() {
  await requireAdminPage({ permission: 'siteNews.manage' });
  const rows = await prisma.news.findMany({
    orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { id: 'desc' }],
    select: { id: true, title: true, category: true, isFeatured: true, publishedAt: true },
  });
  const now = new Date();

  return (
    <>
      <PageHeader
        title="サイトのお知らせ"
        crumbs={[{ label: 'お知らせ' }, { label: 'サイトのお知らせ' }]}
        actions={
          <Link href={adminRoutes.siteNewsNew()} className="adm-btn adm-btn--primary">
            新規作成
          </Link>
        }
      />
      <p className="adm-hint" style={{ marginBottom: 14 }}>
        サイトの「お知らせ」ページと上部のバナーに載せるお知らせです。会員へ通知やメールで届けるときは「会員への配信」を使います。
      </p>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0004', 'お知らせ')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>タイトル</th>
                <th>種類</th>
                <th>公開日時</th>
                <th>状態</th>
                <th>バナー</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const status = statusOf(r.publishedAt, now);
                return (
                  <RowLink key={r.id.toString()} href={adminRoutes.siteNewsEdit(r.id)}>
                    <td>{r.title}</td>
                    <td>{SITE_NEWS_CATEGORIES.find((c) => c.value === r.category)?.label}</td>
                    <td>{r.publishedAt ? formatDateTime(r.publishedAt) : '—'}</td>
                    <td>
                      <span className={`adm-badge ${status.badge}`}>{status.label}</span>
                    </td>
                    <td>{r.isFeatured ? '表示' : '—'}</td>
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
