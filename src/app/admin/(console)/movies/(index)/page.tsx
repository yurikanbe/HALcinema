import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '@/components/admin/PageHeader';
import Pager from '@/components/admin/Pager';
import { GENRES, ageRatingLabel, genreLabel } from '@/lib/admin/constants';
import { formatDate } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminPage } from '@/lib/admin/session';
import { can } from '@/lib/admin/permissions';
import {
  PUBLIC_OPTIONS,
  SHOW_STATUS_OPTIONS,
  movieSearchQuery,
  parseMovieSearch,
  searchMovies,
  type MovieSearch,
} from '../queries';
import RowLink from '@/components/admin/RowLink';

export const metadata: Metadata = { title: '映画一覧' };

const SORTABLE: { key: MovieSearch['sort']; label: string; className?: string }[] = [
  { key: 'title', label: '作品名' },
  { key: 'duration', label: '上映時間（分）', className: 'num' },
  { key: 'releaseDate', label: '公開日' },
  { key: 'ageRating', label: '年齢区分' },
  { key: 'isActive', label: '状態' },
];

/** 04 映画一覧。検索条件・並び順・ページは URL に持つ（詳細から戻ったとき同じ結果になる） */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireAdminPage({ permission: 'movies.view' });
  const canEdit = can(user, 'movies.edit');
  const search = parseMovieSearch(await searchParams);
  const { items, total, page, totalPages } = await searchMovies(search);

  /** 並べ替え用のリンク先 */
  const sortHref = (key: MovieSearch['sort']) =>
    adminRoutes.movies() + movieSearchQuery(search, { sort: key, order: search.sort === key && search.order === 'asc' ? 'desc' : 'asc', page: 1 });
  /** 並べ替え中の列に付ける矢印 */
  const arrow = (key: MovieSearch['sort']) => (search.sort === key ? (search.order === 'asc' ? ' ▲' : ' ▼') : '');
  /** 並べ替え中の列の aria-sort の値 */
  const ariaSort = (key: MovieSearch['sort']) =>
    search.sort === key ? (search.order === 'asc' ? ('ascending' as const) : ('descending' as const)) : undefined;

  return (
    <>
      <PageHeader
        title="映画一覧"
        crumbs={[{ label: '映画管理' }]}
        actions={
          canEdit && (
            <Link href={adminRoutes.movieNew()} className="adm-btn adm-btn--primary">
              新規登録
            </Link>
          )
        }
      />

      {/* GET で送るので Enter でも検索でき、条件は URL に残る */}
      <form method="get" action={adminRoutes.movies()} className="adm-search">
        <div className="adm-field" style={{ flex: '1 1 220px' }}>
          <label className="adm-label" htmlFor="q">
            キーワード
          </label>
          <input id="q" name="q" className="adm-input" maxLength={100} defaultValue={search.keyword} placeholder="作品名・監督名・出演者名" />
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="genre">
            ジャンル
          </label>
          <select id="genre" name="genre" className="adm-select" defaultValue={search.genre}>
            <option value="">すべて</option>
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {genreLabel(g)}
              </option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="pub">
            公開状態
          </label>
          <select id="pub" name="pub" className="adm-select" defaultValue={search.pub}>
            {PUBLIC_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor="status">
            上映状況
          </label>
          <select id="status" name="status" className="adm-select" defaultValue={search.status}>
            {SHOW_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        {/* 並び順は検索しても変えない */}
        <input type="hidden" name="sort" value={search.sort} />
        <input type="hidden" name="order" value={search.order} />
        <div className="adm-actions">
          <button type="submit" className="adm-btn adm-btn--primary">
            検索
          </button>
          <Link href={adminRoutes.movies()} className="adm-btn">
            クリア
          </Link>
        </div>
      </form>

      <p className="adm-count">全{total}件</p>

      {items.length === 0 ? (
        <div className="adm-table-wrap">
          <p className="adm-empty">{msg('I0004', '映画')}</p>
        </div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>ポスター</th>
                {SORTABLE.slice(0, 1).map((c) => (
                  <th key={c.key} aria-sort={ariaSort(c.key)}>
                    <Link href={sortHref(c.key)} className="adm-sort">
                      {c.label}
                      {arrow(c.key)}
                    </Link>
                  </th>
                ))}
                <th>監督</th>
                {SORTABLE.slice(1).map((c) => (
                  <th key={c.key} className={c.className} aria-sort={ariaSort(c.key)}>
                    <Link href={sortHref(c.key)} className="adm-sort">
                      {c.label}
                      {arrow(c.key)}
                    </Link>
                  </th>
                ))}
                {canEdit && <th>編集</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <RowLink key={m.id} href={adminRoutes.movieDetail(m.id)}>
                  <td>{m.posterUrl ? <img className="adm-thumb" src={m.posterUrl} alt="" /> : <span className="adm-thumb" />}</td>
                  <td>{m.title}</td>
                  <td>{m.directorNames || '—'}</td>
                  <td className="num">{m.durationMinutes}</td>
                  <td>{formatDate(m.releaseDate)}</td>
                  <td>{ageRatingLabel(m.ageRating)}</td>
                  <td>
                    <span className={`adm-badge ${m.isActive ? 'adm-badge--blue' : 'adm-badge--gray'}`}>{m.isActive ? '公開' : '非公開'}</span>
                  </td>
                  {canEdit && (
                    <td>
                      <Link href={adminRoutes.movieEdit(m.id)} className="adm-link" aria-label={`${m.title}を編集`}>
                        編集
                      </Link>
                    </td>
                  )}
                </RowLink>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} totalPages={totalPages} hrefFor={(p) => adminRoutes.movies() + movieSearchQuery(search, { page: p })} />
    </>
  );
}
