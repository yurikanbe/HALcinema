/** 入力チェック（クライアントとサーバーで共通） */
import { msg } from './messages';

export type FieldErrors = Record<string, string>;

export const IMAGE_TYPES = ['image/jpeg', 'image/png'];
export const POSTER_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const MAX_CAST = 20;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const YOUTUBE_RE = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|embed\/|shorts\/)|youtu\.be\/)[\w-]{11}([?&#].*)?$/;
const HIRAGANA_RE = /^[ぁ-ゖー\s　・]+$/;

/** メールアドレスの形式か */
export function isEmail(value: string) {
  return EMAIL_RE.test(value);
}

/** 8文字以上、英字と数字を両方含む */
export function isStrongPassword(value: string) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

/** 受け付ける画像（形式・サイズ）か */
export function isAcceptedImage(file: { type: string; size: number }, maxBytes: number) {
  return IMAGE_TYPES.includes(file.type) && file.size <= maxBytes;
}

// 映画登録・映画編集

export interface MovieInput {
  title: string;
  genres: string[];
  runtime: string;
  releaseDate: string;
  ageRating: string;
  directorIds: string[];
  castIds: string[];
  synopsis: string;
  trailerUrl: string;
  isPublic: string; // 'true' | 'false'
  theaterTypes: string[]; // 上映するシアター（自動編成に使う）
  screeningEndDate: string; // 上映終了日。空なら終了日なし
  hasPoster: boolean; // 新しい画像を選んだ、または登録済み画像がある
}

/** 映画の入力チェック */
export function validateMovie(input: MovieInput): FieldErrors {
  const e: FieldErrors = {};
  const required: [keyof MovieInput, string, boolean][] = [
    ['title', '作品名', !input.title.trim()],
    ['genres', 'ジャンル', input.genres.length === 0],
    ['runtime', '上映時間', !input.runtime.trim()],
    ['releaseDate', '公開日', !input.releaseDate],
    ['ageRating', '年齢区分', !input.ageRating],
    ['directorIds', '監督', input.directorIds.length === 0],
    ['synopsis', 'あらすじ', !input.synopsis.trim()],
    ['isPublic', '公開状態', input.isPublic !== 'true' && input.isPublic !== 'false'],
  ];
  for (const [key, label, missing] of required) {
    if (missing) e[key] = msg('E0001', label);
  }
  if (!input.hasPoster) e.poster = msg('E0001', 'ポスター画像');

  if (!e.title && input.title.trim().length > 100) e.title = msg('E0002', '作品名', 100);
  if (!e.synopsis && input.synopsis.length > 1000) e.synopsis = msg('E0002', 'あらすじ', 1000);
  if (!e.runtime) {
    const n = Number(input.runtime);
    // 数字でない入力も範囲外と同じ E0004 で知らせる（入れてよい値をそのまま示す）
    if (!/^\d+$/.test(input.runtime.trim()) || n < 1 || n > 600) e.runtime = msg('E0004', '上映時間', 1, 600);
  }
  if (input.trailerUrl.trim() && !YOUTUBE_RE.test(input.trailerUrl.trim())) e.trailerUrl = msg('E0003', '予告編URL');
  if (input.castIds.length > MAX_CAST) e.castIds = msg('E0021', MAX_CAST);
  if (input.screeningEndDate && input.releaseDate && input.screeningEndDate < input.releaseDate) {
    e.screeningEndDate = msg('E0035');
  }
  return e;
}

// 人物登録・編集

export interface PersonInput {
  name: string;
  kana: string;
  isDirector: boolean;
  isActor: boolean;
  profile: string;
}

/** 人物の入力チェック */
export function validatePerson(input: PersonInput): FieldErrors {
  const e: FieldErrors = {};
  if (!input.name.trim()) e.name = msg('E0001', '名前');
  else if (input.name.trim().length > 50) e.name = msg('E0002', '名前', 50);
  if (!input.kana.trim()) e.kana = msg('E0001', 'ふりがな');
  else if (input.kana.trim().length > 50) e.kana = msg('E0002', 'ふりがな', 50);
  else if (!HIRAGANA_RE.test(input.kana.trim())) e.kana = msg('E0003', 'ふりがな');
  if (!input.isDirector && !input.isActor) e.role = msg('E0001', '区分');
  if (input.profile.length > 500) e.profile = msg('E0002', '紹介文', 500);
  return e;
}
