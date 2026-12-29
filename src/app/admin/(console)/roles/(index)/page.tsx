import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import RowLink from '@/components/admin/RowLink';
import { msg } from '@/lib/admin/messages';
import { ALL_PERMISSIONS } from '@/lib/admin/permissions';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { listRoles } from '../queries';

export const metadata: Metadata = { title: 'ロール一覧' };

/** 32 ロール一覧（運営管理者のみ）。運営スタッフに割り当てる「できる操作の組み合わせ」 */
export default async function Page() {
  await requireAdminPage({ adminOnly: true });
  const rows = await listRoles();

  return (
    <>
      <PageHeader
        title="ロール一覧"
        crumbs={[{ label: 'アカウント', href: adminRoutes.accounts() }, { label: 'ロール' }]}
        actions={
          <Link href={adminRoutes.roleNew()} className="adm-btn adm-btn--primary">
            新規登録
          </Link>
        }
      />
      <p className="adm-hint" style={{ marginBottom: 14 }}>
        運営スタッフは、割り当てたロールの権限だけを使えます。運営管理者はロールに関係なく、すべての操作ができます。
      </p>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0004', 'ロール')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>ロール名</th>
                <th>説明</th>
                <th className="num">権限</th>
                <th className="num">アカウント数</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <RowLink key={r.id} href={adminRoutes.roleEdit(r.id)}>
                  <td>{r.name}</td>
                  <td>{r.description || '—'}</td>
                  <td className="num">
                    {r.permissions.length} / {ALL_PERMISSIONS.length}
                  </td>
                  <td className="num">{r.accountCount}</td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
