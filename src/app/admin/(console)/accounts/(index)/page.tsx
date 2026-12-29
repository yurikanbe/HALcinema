import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import { ADMIN_ROLE_LABEL } from '@/lib/admin/constants';
import { formatDateTime } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';
import { ACCOUNT_STATUS_LABEL, searchAccounts } from '../queries';

export const metadata: Metadata = { title: 'アカウント一覧' };

/** 22 アカウント一覧（運営管理者のみ）。アカウントは削除できない（使わなくなったものは「停止」） */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ adminOnly: true });
  const raw = await searchParams;
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const keyword = one('q').trim().slice(0, 255);
  const role = one('role') === 'ADMIN' || one('role') === 'STAFF' ? (one('role') as 'ADMIN' | 'STAFF') : '';
  const status = one('status') === 'ACTIVE' || one('status') === 'SUSPENDED' ? (one('status') as 'ACTIVE' | 'SUSPENDED') : '';

  const rows = await searchAccounts({ keyword, role, status });

  return (
    <>
      <PageHeader
        title="アカウント一覧"
        crumbs={[{ label: 'アカウント' }]}
        actions={
          <Link href={adminRoutes.accountNew()} className="adm-btn adm-btn--primary">
            新規登録
          </Link>
        }
      />

      <form method="get" action={adminRoutes.accounts()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 220px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={255} defaultValue={keyword} placeholder="名前・メールアドレス" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="role">
            権限
          </label>
          <select id="role" name="role" className="adm-select" defaultValue={role}>
            <option value="">すべて</option>
            <option value="ADMIN">{ADMIN_ROLE_LABEL.ADMIN}</option>
            <option value="STAFF">{ADMIN_ROLE_LABEL.STAFF}</option>
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="status">
            状態
          </label>
          <select id="status" name="status" className="adm-select" defaultValue={status}>
            <option value="">すべて</option>
            <option value="ACTIVE">{ACCOUNT_STATUS_LABEL.ACTIVE}</option>
            <option value="SUSPENDED">{ACCOUNT_STATUS_LABEL.SUSPENDED}</option>
          </select>
        </div>
        <button type="submit" className="adm-btn adm-btn--primary">
          検索
        </button>
      </form>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0004', 'アカウント')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>名前</th>
                <th>メールアドレス</th>
                <th>権限</th>
                <th>状態</th>
                <th>最終ログイン日時</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <RowLink key={a.id} href={adminRoutes.accountEdit(a.id)}>
                  <td>{a.name}</td>
                  <td>{a.email}</td>
                  <td>
                    {ADMIN_ROLE_LABEL[a.role]}
                    {a.role === 'STAFF' && <span className="adm-muted">（{a.staffRoleName ?? 'ロールなし'}）</span>}
                  </td>
                  <td>
                    <span className={`adm-badge ${a.status === 'ACTIVE' ? 'adm-badge--blue' : 'adm-badge--red'}`}>{ACCOUNT_STATUS_LABEL[a.status]}</span>
                  </td>
                  <td>{a.lastLoginAt ? formatDateTime(a.lastLoginAt) : '—'}</td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
