/** 管理画面の URL の一覧（画面間のリンクは必ずここを使う） */
export const adminRoutes = {
  login: () => '/admin/login', // 01 管理者ログイン
  passwordReset: () => '/admin/password-reset', // 02 パスワード再設定
  dashboard: () => '/admin', // 03 ダッシュボード

  movies: () => '/admin/movies', // 04 映画一覧
  movieNew: () => '/admin/movies/new', // 05 映画登録
  movieEdit: (id: string | bigint) => `/admin/movies/${id}/edit`, // 06 映画編集
  movieDetail: (id: string | bigint) => `/admin/movies/${id}`, // 07 映画詳細

  schedules: () => '/admin/schedules', // 08 上映スケジュール一覧
  /** 09 上映スケジュール登録。movieId（映画詳細から）、screenId・date・time（空き時間帯から）を渡せる */
  scheduleNew: (params: { movieId?: string; screenId?: string; date?: string; time?: string } = {}) =>
    withQuery('/admin/schedules/new', params),
  scheduleEdit: (id: string | bigint) => `/admin/schedules/${id}/edit`, // 10 上映スケジュール編集
  /** 24 上映スケジュール並べ替え（シアターごとの1日のタイムライン）。theater は starry / abyss / cyber */
  scheduleBoard: (params: { theater?: string; date?: string } = {}) => withQuery('/admin/schedules/board', params),

  screens: () => '/admin/screens', // 11 スクリーン一覧
  screenEdit: (id: string | bigint) => `/admin/screens/${id}/edit`, // 12 スクリーン編集

  people: () => '/admin/people', // 13 人物一覧
  personNew: () => '/admin/people/new', // 14 人物登録・編集（新規）
  personEdit: (id: string | bigint) => `/admin/people/${id}/edit`, // 14 人物登録・編集（編集）

  members: () => '/admin/members', // 15 会員一覧
  /** 16 会員詳細（予約一覧から開くときは戻り先の条件を渡す） */
  memberDetail: (id: string, params: { from?: 'reservations'; back?: string } = {}) =>
    withQuery(`/admin/members/${id}`, params),

  news: () => '/admin/news', // 17 お知らせ一覧
  newsNew: () => '/admin/news/new', // 18 お知らせ作成・編集（新規）
  newsEdit: (id: string | bigint) => `/admin/news/${id}/edit`, // 18 お知らせ作成・編集（編集）

  siteNews: () => '/admin/site-news', // 25 サイトのお知らせ一覧（予約サイトの /news に載せるもの）
  siteNewsNew: () => '/admin/site-news/new', // 26 サイトのお知らせ作成・編集（新規）
  siteNewsEdit: (id: string | bigint) => `/admin/site-news/${id}/edit`, // 26 サイトのお知らせ作成・編集（編集）

  sales: () => '/admin/sales', // 19 売上サマリー
  /** 20 予約一覧。売上サマリーからは movieId・from・to で絞り込んで開く */
  reservations: (params: { movieId?: string; from?: string; to?: string } = {}) =>
    withQuery('/admin/reservations', params),

  pricing: () => '/admin/pricing', // 21 料金設定
  concessions: () => '/admin/concessions', // 27 館内フード

  accounts: () => '/admin/accounts', // 22 アカウント一覧
  accountNew: () => '/admin/accounts/new', // 23 アカウント登録・編集（新規）
  accountEdit: (id: string) => `/admin/accounts/${id}/edit`, // 23 アカウント登録・編集（編集）

  auditLogs: () => '/admin/audit-logs', // 28 操作履歴
};

/** パスにクエリ文字列を付ける（空の値は除く） */
function withQuery(path: string, params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export interface MenuItem {
  label: string;
  href: string;
  /** この URL で始まる画面にいるとき、メニューを強調する */
  match: string[];
  adminOnly?: boolean;
  children?: MenuItem[];
}

/** サイドメニュー（ワイヤーフレームの並び順）。adminOnly は運営スタッフには表示しない */
export const ADMIN_MENU: MenuItem[] = [
  { label: 'ダッシュボード', href: adminRoutes.dashboard(), match: [] },
  { label: '映画管理', href: adminRoutes.movies(), match: ['/admin/movies'] },
  { label: '上映スケジュール', href: adminRoutes.schedules(), match: ['/admin/schedules'] },
  { label: 'スクリーン', href: adminRoutes.screens(), match: ['/admin/screens'], adminOnly: true },
  { label: '人物', href: adminRoutes.people(), match: ['/admin/people'] },
  { label: '会員', href: adminRoutes.members(), match: ['/admin/members'], adminOnly: true },
  {
    label: 'お知らせ',
    href: adminRoutes.news(),
    match: ['/admin/news', '/admin/site-news'],
    children: [
      { label: '会員への配信', href: adminRoutes.news(), match: ['/admin/news'] },
      { label: 'サイトのお知らせ', href: adminRoutes.siteNews(), match: ['/admin/site-news'] },
    ],
  },
  {
    label: '売上',
    href: adminRoutes.sales(),
    match: ['/admin/sales', '/admin/reservations'],
    adminOnly: true,
    children: [
      { label: '売上サマリー', href: adminRoutes.sales(), match: ['/admin/sales'] },
      { label: '予約一覧', href: adminRoutes.reservations(), match: ['/admin/reservations'] },
    ],
  },
  { label: '館内フード', href: adminRoutes.concessions(), match: ['/admin/concessions'] },
  { label: '料金設定', href: adminRoutes.pricing(), match: ['/admin/pricing'], adminOnly: true },
  { label: 'アカウント', href: adminRoutes.accounts(), match: ['/admin/accounts'], adminOnly: true },
  { label: '操作履歴', href: adminRoutes.auditLogs(), match: ['/admin/audit-logs'], adminOnly: true },
];
