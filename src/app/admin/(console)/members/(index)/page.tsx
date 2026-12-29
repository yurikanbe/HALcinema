import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import Pager from '@/components/admin/Pager';
import { Message } from '@/components/admin/Message';
import { formatDate } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { parsePeriod } from '../../sales/period';
import { MEMBER_STATUS_LABEL, memberQuery, parseMemberSearch, searchMembers } from '../queries';

export const metadata: Metadata = { title: '会員一覧' };

/** 15 会員一覧（権限が必要）。検索条件は URL に持つ */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'members.view' });
  const raw = await searchParams;
  const period = parsePeriod(raw.from, raw.to);
  const search = parseMemberSearch(raw, period);
  // 登録期間の開始が終了より後のときは検索せず、E0060 だけを出す
  const result = period.error ? null : await searchMembers(search);

  return (
    <>
      <PageHeader title="会員一覧" crumbs={[{ label: '会員' }]} />

      <form method="get" action={adminRoutes.members()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 220px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={255} defaultValue={search.keyword} placeholder="名前・メールアドレス" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="status">
            利用状態
          </label>
          <select id="status" name="status" className="adm-select" defaultValue={search.status}>
            <option value="">すべて</option>
            <option value="ACTIVE">{MEMBER_STATUS_LABEL.ACTIVE}</option>
            <option value="SUSPENDED">{MEMBER_STATUS_LABEL.SUSPENDED}</option>
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="from">
            登録期間（開始）
          </label>
          <input id="from" name="from" type="date" className="adm-input" defaultValue={period.from} />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="to">
            登録期間（終了）
          </label>
          <input id="to" name="to" type="date" className="adm-input" defaultValue={period.to} />
        </div>
        <div className="adm-actions">
          <button type="submit" className="adm-btn adm-btn--primary">
            検索
          </button>
          {/* クリア：条件を初期値に戻して再検索 */}
          <Link href={adminRoutes.members()} className="adm-btn">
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
              <p className="adm-empty">{msg('I0004', '会員')}</p>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>会員ID</th>
                    <th>名前</th>
                    <th>メールアドレス</th>
                    <th>登録日</th>
                    <th className="num">予約件数</th>
                    <th className="num">推し登録数</th>
                    <th>状態</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((m) => (
                    <RowLink key={m.id} href={adminRoutes.memberDetail(m.id)}>
                      <td>{m.memberId}</td>
                      <td>{m.name}</td>
                      <td>{m.email}</td>
                      <td>{formatDate(m.createdAt)}</td>
                      <td className="num">{m.bookingCount}</td>
                      <td className="num">{m.favoriteCount}</td>
                      <td>
                        <span className={`adm-badge ${m.status === 'ACTIVE' ? 'adm-badge--blue' : 'adm-badge--red'}`}>{MEMBER_STATUS_LABEL[m.status]}</span>
                      </td>
                    </RowLink>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <Pager page={result.page} totalPages={result.totalPages} hrefFor={(p) => adminRoutes.members() + memberQuery(search, p)} />
        </>
      )}
    </>
  );
}
