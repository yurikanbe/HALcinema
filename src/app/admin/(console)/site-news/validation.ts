/** 公開のお知らせ（サイトに載せるお知らせ）の入力チェック */
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';
import { parseScheduledAt } from '../news/validation';

export type SiteNewsCategoryValue = 'CAMPAIGN' | 'EVENT' | 'ANNOUNCEMENT';

export const SITE_NEWS_TITLE_MAX = 100;
export const SITE_NEWS_BODY_MAX = 2000;

export const SITE_NEWS_CATEGORIES: { value: SiteNewsCategoryValue; label: string }[] = [
  { value: 'CAMPAIGN', label: 'キャンペーン' },
  { value: 'EVENT', label: 'イベント' },
  { value: 'ANNOUNCEMENT', label: 'お知らせ' },
];

export interface SiteNewsInput {
  title: string;
  category: string;
  body: string;
  /** 'publish'（公開する）か 'draft'（下書き） */
  visibility: string;
  /** 公開日時。日本時間の 'yyyy-mm-ddThh:mm' */
  publishedAt: string;
  featured: boolean;
}

/** 入力チェック（下書きでも文字数と必須項目を確かめる） */
export function validateSiteNews(input: SiteNewsInput): FieldErrors {
  const e: FieldErrors = {};
  if (!input.title.trim()) e.title = msg('E0001', 'タイトル');
  else if (input.title.trim().length > SITE_NEWS_TITLE_MAX) e.title = msg('E0002', 'タイトル', SITE_NEWS_TITLE_MAX);
  if (!SITE_NEWS_CATEGORIES.some((c) => c.value === input.category)) e.category = msg('E0001', '種類');
  if (!input.body.trim()) e.body = msg('E0001', '本文');
  else if (input.body.length > SITE_NEWS_BODY_MAX) e.body = msg('E0002', '本文', SITE_NEWS_BODY_MAX);
  if (input.visibility !== 'publish' && input.visibility !== 'draft') e.visibility = msg('E0001', '公開状態');
  if (input.visibility === 'publish') {
    if (!input.publishedAt) e.publishedAt = msg('E0001', '公開日時');
    else if (!parseScheduledAt(input.publishedAt)) e.publishedAt = msg('E0003', '公開日時');
  }
  return e;
}
