import type { AgeRating, CreatorRole, UserRole } from '@prisma/client';

/** 映画のジャンル（運営が固定で持つ選択肢。値は予約サイトの既存データと同じ） */
/** 上映するシアター（映画登録・編集で選ぶ。自動編成はこのシアターのスクリーンに組む） */
export const THEATER_TYPES = [
  { value: 'starry', label: 'Starry Theater' },
  { value: 'abyss', label: 'Abyss Theater' },
  { value: 'cyber', label: 'Cyber Theater' },
] as const;

export const GENRES = [
  'アクション',
  'アドベンチャー',
  'アニメ',
  'コメディ',
  'サスペンス',
  'ミステリー',
  'SF_ファンタジー',
  'ドラマ',
  '恋愛',
  'ホラー',
  '音楽',
  '時代劇',
  'ドキュメンタリー',
] as const;

/** ジャンルの表示名 */
export function genreLabel(value: string): string {
  return value.replace('_', '・');
}

export const AGE_RATINGS: { value: AgeRating; label: string }[] = [
  { value: 'G', label: 'G' },
  { value: 'PG12', label: 'PG12' },
  { value: 'R15', label: 'R15+' },
  { value: 'R18', label: 'R18+' },
];

/** 年齢区分の表示名 */
export function ageRatingLabel(value: AgeRating): string {
  return AGE_RATINGS.find((r) => r.value === value)?.label ?? value;
}

export const CREATOR_ROLE_LABEL: Record<CreatorRole, string> = {
  DIRECTOR: '監督',
  ACTOR: '俳優',
  BOTH: '監督・俳優',
};

/** 管理画面に入れる権限 */
export const ADMIN_ROLES: UserRole[] = ['ADMIN', 'STAFF'];

export const ADMIN_ROLE_LABEL: Record<string, string> = {
  ADMIN: '運営管理者',
  STAFF: '運営スタッフ',
};

/** 映画一覧の1ページ件数 */
export const MOVIE_PAGE_SIZE = 20;

/** 無操作で自動ログアウトするまでの時間（ミリ秒） */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

/** ログインロック：連続失敗回数とロック時間 */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MS = 15 * 60 * 1000;

/** パスワード再設定リンクの有効期限 */
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
