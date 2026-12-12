import { describe, expect, it } from 'vitest';
import { validateSiteNews, type SiteNewsInput } from '@/app/admin/(console)/site-news/validation';
import { newsExcerpt } from '@/lib/site/news';

// 正しい入力の見本
const valid: SiteNewsInput = {
  title: '年末年始の営業時間',
  category: 'ANNOUNCEMENT',
  body: '12月31日は22時までの営業です。',
  visibility: 'publish',
  publishedAt: '2026-12-20T10:00',
  featured: false,
};

// 公開のお知らせの入力チェック
describe('validateSiteNews', () => {
  it('正しい入力はエラーなし', () => {
    expect(validateSiteNews(valid)).toEqual({});
  });

  it('必須項目と文字数を確かめる', () => {
    const e = validateSiteNews({ ...valid, title: ' ', body: '', category: 'OTHER' });
    expect(Object.keys(e).sort()).toEqual(['body', 'category', 'title']);
    expect(validateSiteNews({ ...valid, title: 'あ'.repeat(101) }).title).toBeTruthy();
  });

  it('公開するときだけ公開日時が要る', () => {
    expect(validateSiteNews({ ...valid, publishedAt: '' }).publishedAt).toBeTruthy();
    expect(validateSiteNews({ ...valid, publishedAt: '2026/12/20' }).publishedAt).toBeTruthy();
    expect(validateSiteNews({ ...valid, visibility: 'draft', publishedAt: '' })).toEqual({});
  });
});

// 一覧とバナーに出す要約
describe('newsExcerpt', () => {
  it('最初の段落だけを使い、長ければ60文字で切る', () => {
    expect(newsExcerpt('1段落目です。\n\n2段落目です。')).toBe('1段落目です。');
    expect(newsExcerpt('あ'.repeat(70))).toBe(`${'あ'.repeat(60)}…`);
  });
});
