import { describe, expect, it } from 'vitest';
import { buildOptionLabel, findMenuItem, isChoiceSoldOut, MENU_CATEGORIES, MENU_OPTION_SETS } from '@/lib/concession/menu';

describe('館内フードのメニュー', () => {
  /** slug が重複せず、選択肢の名前がすべて定義されていること */
  it('slug が重複せず選択肢も定義済み', () => {
    const items = MENU_CATEGORIES.flatMap((c) => c.groups.flatMap((g) => g.items));
    const slugs = items.map((i) => i.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const item of items) {
      for (const key of item.options ?? []) expect(MENU_OPTION_SETS[key]).toBeDefined();
      expect(item.price).toBeGreaterThan(0);
    }
  });

  /** 選択肢のない商品はラベルなし */
  it('選択肢のない商品は null', () => {
    expect(buildOptionLabel('ice-cola', undefined)).toBeNull();
    expect(findMenuItem('ice-cola')?.category).toBe('ドリンク');
  });

  /** 正しく選べばラベルになる */
  it('セットの味とドリンクをラベルにする', () => {
    expect(
      buildOptionLabel('set-popcorn-m', { popcornFlavor: ['塩キャラメル'], setDrink: ['コーラ'] }),
    ).toBe('味：塩キャラメル / ドリンク：コーラ');
    expect(buildOptionLabel('popcorn-half-s', { popcornHalf: ['塩', 'キャラメル'] })).toBe('味（2つ）：塩・キャラメル');
  });

  /** 足りない・重複・メニューにない選択は受けない */
  it('不正な選択は例外', () => {
    expect(() => buildOptionLabel('popcorn-s', {})).toThrow();
    expect(() => buildOptionLabel('popcorn-half-s', { popcornHalf: ['塩', '塩'] })).toThrow();
    expect(() => buildOptionLabel('set-nachos-cheese', { setDrink: ['ステラ・ホライズン'] })).toThrow();
  });

  /** 売り切れの単品はセットの選択肢でも選べない */
  it('売り切れのドリンクはセットで選べない', () => {
    const soldOut = new Set(['ice-cola']);
    expect(isChoiceSoldOut('setDrink', 'コーラ', soldOut)).toBe(true);
    expect(isChoiceSoldOut('popcornFlavor', '塩', soldOut)).toBe(false);
    expect(() => buildOptionLabel('set-nachos-cheese', { setDrink: ['コーラ'] }, soldOut)).toThrow('売り切れ');
    expect(buildOptionLabel('set-nachos-cheese', { setDrink: ['緑茶'] }, soldOut)).toBe('ドリンク：緑茶');
  });
});
