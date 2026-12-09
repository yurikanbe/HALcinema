import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { MOVIE_PAGE_SIZE } from '@/lib/admin/constants';
import { jstDbDate, startOfJstDay } from '@/lib/admin/dates';

/** 04 映画一覧の検索条件（URL の値を整えたもの） */
export interface MovieSearch {
  keyword: string;
  genre: string;
  pub: 'all' | 'public' | 'private';
  status: 'all' | 'showing' | 'upcoming' | 'ended';
  sort: 'title' | 'duration' | 'releaseDate' | 'ageRating' | 'isActive';
  order: 'asc' | 'desc';
  page: number;
}

export const SHOW_STATUS_OPTIONS: { value: MovieSearch['status']; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'showing', label: '上映中' },
  { value: 'upcoming', label: '上映予定' },
  { value: 'ended', label: '上映終了' },
];

export const PUBLIC_OPTIONS: { value: MovieSearch['pub']; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'public', label: '公開' },
  { value: 'private', label: '非公開' },
];

/** 許可された値ならそのまま、違えば既定値を返す */
function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** URL のクエリを検索条件にする（不正な値は初期値にする） */
export function parseMovieSearch(raw: Record<string, string | string[] | undefined>): MovieSearch {
  /** 検索条件の値を1つ取り出す */
  const one = (key: string) => {
    const v = raw[key];
    return typeof v === 'string' ? v : undefined;
  };
  const page = Number(one('page'));
  return {
    keyword: (one('q') ?? '').trim().slice(0, 100),
    genre: one('genre') ?? '',
    pub: pick(one('pub'), ['all', 'public', 'private'], 'all'),
    status: pick(one('status'), ['all', 'showing', 'upcoming', 'ended'], 'all'),
    sort: pick(one('sort'), ['title', 'duration', 'releaseDate', 'ageRating', 'isActive'], 'releaseDate'),
    order: pick(one('order'), ['asc', 'desc'], 'desc'),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** 検索条件を URL のクエリ文字列にする（初期値は省略）。並べ替え・ページ移動のリンクに使う */
export function movieSearchQuery(s: MovieSearch, override: Partial<MovieSearch> = {}): string {
  const v = { ...s, ...override };
  const q = new URLSearchParams();
  if (v.keyword) q.set('q', v.keyword);
  if (v.genre) q.set('genre', v.genre);
  if (v.pub !== 'all') q.set('pub', v.pub);
  if (v.status !== 'all') q.set('status', v.status);
  if (v.sort !== 'releaseDate' || v.order !== 'desc') {
    q.set('sort', v.sort);
    q.set('order', v.order);
  }
  if (v.page > 1) q.set('page', String(v.page));
  const text = q.toString();
  return text ? `?${text}` : '';
}

/** 上映中＝今日以降の有効な上映枠がある。上映予定＝上映枠がなく公開日が今日以降。上映終了＝それ以外 */
function showStatusWhere(status: MovieSearch['status']): Prisma.MovieWhereInput {
  const upcomingShow = { startTime: { gte: startOfJstDay() }, status: { not: 'CANCELLED' as const } };
  const today = jstDbDate(0);
  if (status === 'showing') return { screenings: { some: upcomingShow } };
  if (status === 'upcoming') return { screenings: { none: upcomingShow }, releaseDate: { gte: today } };
  if (status === 'ended') return { screenings: { none: upcomingShow }, OR: [{ releaseDate: null }, { releaseDate: { lt: today } }] };
  return {};
}

/** 一覧の並び順を作る */
function orderBy(s: MovieSearch): Prisma.MovieOrderByWithRelationInput[] {
  const dir = s.order;
  const primary: Prisma.MovieOrderByWithRelationInput =
    s.sort === 'title'
      ? { titleJa: dir }
      : s.sort === 'duration'
        ? { durationMinutes: dir }
        : s.sort === 'ageRating'
          ? { ageRating: dir }
          : s.sort === 'isActive'
            ? { isActive: dir }
            : { releaseDate: { sort: dir, nulls: 'last' } };
  return [primary, { id: 'desc' }];
}

export interface MovieRow {
  id: string;
  posterUrl: string | null;
  title: string;
  directorNames: string;
  durationMinutes: number;
  releaseDate: Date | null;
  ageRating: Prisma.MovieGetPayload<object>['ageRating'];
  isActive: boolean;
}

/** 映画を検索する（件数とページつき） */
export async function searchMovies(s: MovieSearch): Promise<{ items: MovieRow[]; total: number; page: number; totalPages: number }> {
  const and: Prisma.MovieWhereInput[] = [showStatusWhere(s.status)];
  if (s.keyword) {
    // 作品名・監督名・出演者名の部分一致
    and.push({
      OR: [
        { titleJa: { contains: s.keyword, mode: 'insensitive' } },
        { creators: { some: { creator: { name: { contains: s.keyword, mode: 'insensitive' } } } } },
      ],
    });
  }
  // 管理画面で保存した映画は genres、それ以前（シード等）の映画は代表ジャンル（genre）だけに入っている
  if (s.genre) and.push({ OR: [{ genres: { has: s.genre } }, { genre: s.genre }] });
  if (s.pub !== 'all') and.push({ isActive: s.pub === 'public' });
  const where: Prisma.MovieWhereInput = { AND: and };

  /** 指定ページの一覧を取得する */
  const findPage = (p: number) =>
    prisma.movie.findMany({
      where,
      orderBy: orderBy(s),
      skip: (p - 1) * MOVIE_PAGE_SIZE,
      take: MOVIE_PAGE_SIZE,
      select: {
        id: true,
        posterImageUrl: true,
        titleJa: true,
        durationMinutes: true,
        releaseDate: true,
        ageRating: true,
        isActive: true,
        creators: { where: { role: 'DIRECTOR' }, orderBy: { creatorId: 'asc' }, select: { creator: { select: { name: true } } } },
      },
    });
  // 件数と一覧を並行して取得
  const [total, firstRows] = await Promise.all([prisma.movie.count({ where }), findPage(s.page)]);
  const totalPages = Math.max(1, Math.ceil(total / MOVIE_PAGE_SIZE));
  const page = Math.min(s.page, totalPages);
  const rows = page === s.page ? firstRows : await findPage(page);

  return {
    total,
    page,
    totalPages,
    items: rows.map((r) => ({
      id: r.id.toString(),
      posterUrl: r.posterImageUrl,
      title: r.titleJa,
      directorNames: r.creators.map((c) => c.creator.name).join('、'),
      durationMinutes: r.durationMinutes,
      releaseDate: r.releaseDate,
      ageRating: r.ageRating,
      isActive: r.isActive,
    })),
  };
}

/** 編集・詳細で使う映画本体（監督・出演者つき）。なければ null */
export async function getMovie(idText: string) {
  if (!/^\d+$/.test(idText)) return null;
  const movie = await prisma.movie.findUnique({
    where: { id: BigInt(idText) },
    include: { creators: { orderBy: { creatorId: 'asc' }, include: { creator: { select: { id: true, name: true } } } } },
  });
  if (!movie) return null;
  return {
    ...movie,
    // 管理画面で保存した映画は genres に入る。それ以前の映画は代表ジャンル（genre）だけのことがある
    genreList: movie.genres.length > 0 ? movie.genres : movie.genre ? [movie.genre] : [],
    directors: movie.creators.filter((c) => c.role === 'DIRECTOR').map((c) => ({ id: c.creator.id.toString(), name: c.creator.name })),
    cast: movie.creators.filter((c) => c.role === 'ACTOR').map((c) => ({ id: c.creator.id.toString(), name: c.creator.name })),
  };
}
