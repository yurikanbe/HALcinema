import type { Metadata } from 'next';
import Link from 'next/link';
import type { CreatorRole } from '@prisma/client';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { CREATOR_ROLE_LABEL } from '@/lib/admin/constants';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import RowLink from '@/components/admin/RowLink';

export const metadata: Metadata = { title: '人物一覧' };

const ROLES: CreatorRole[] = ['DIRECTOR', 'ACTOR', 'BOTH'];

/** 13 人物一覧。並び順はふりがなの五十音順 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage({ permission: 'people.manage' });
  const raw = await searchParams;
  const keyword = (typeof raw.q === 'string' ? raw.q : '').trim().slice(0, 50);
  const role = ROLES.find((r) => r === raw.role);

  const rows = await prisma.creator.findMany({
    where: {
      ...(keyword
        ? { OR: [{ name: { contains: keyword, mode: 'insensitive' } }, { nameKana: { contains: keyword, mode: 'insensitive' } }] }
        : {}),
      ...(role ? { role } : {}),
    },
    orderBy: [{ nameKana: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      nameKana: true,
      role: true,
      imageUrl: true,
      // 関連作品数は、同じ映画に監督と出演者で入っていても1本と数える
      movies: { select: { movieId: true } },
      _count: { select: { userFavorites: true } },
    },
  });

  return (
    <>
      <PageHeader
        title="人物一覧"
        crumbs={[{ label: '人物' }]}
        actions={
          <Link href={adminRoutes.personNew()} className="adm-btn adm-btn--primary">
            新規登録
          </Link>
        }
      />

      <form method="get" action={adminRoutes.people()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 220px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={50} defaultValue={keyword} placeholder="名前・ふりがな" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="role">
            区分
          </label>
          <select id="role" name="role" className="adm-select" defaultValue={role ?? ''}>
            <option value="">すべて</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {CREATOR_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="adm-btn adm-btn--primary">
          検索
        </button>
      </form>

      <div className="adm-table-wrap">
        {rows.length === 0 ? (
          <p className="adm-empty">{msg('I0004', '人物')}</p>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>写真</th>
                <th>名前</th>
                <th>ふりがな</th>
                <th>区分</th>
                <th className="num">関連作品数</th>
                <th className="num">推し登録数</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <RowLink key={p.id.toString()} href={adminRoutes.personEdit(p.id)}>
                  <td>{p.imageUrl ? <img className="adm-thumb adm-thumb--round" src={p.imageUrl} alt="" /> : <span className="adm-thumb adm-thumb--round" />}</td>
                  <td>{p.name}</td>
                  <td>{p.nameKana ?? '—'}</td>
                  <td>{CREATOR_ROLE_LABEL[p.role]}</td>
                  <td className="num">{new Set(p.movies.map((m) => m.movieId)).size}</td>
                  <td className="num">{p._count.userFavorites}</td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
