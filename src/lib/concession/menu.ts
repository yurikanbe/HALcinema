import menuJson from '@/data/concessionMenu.json';

export interface MenuOptionSet {
  label: string;
  choices: string[];
  /** 選ぶ数（省略時は1つ） */
  pick?: number;
  /** 選択肢に対応する単品の slug（その単品が売り切れなら選べない） */
  slugs?: string[];
}

export interface MenuItemDef {
  slug: string;
  name: string;
  price: number;
  desc?: string;
  options?: string[];
}

export interface MenuGroupDef {
  name: string;
  note?: string;
  items: MenuItemDef[];
}

export interface MenuCategoryDef {
  id: string;
  name: string;
  note?: string;
  groups: MenuGroupDef[];
}

/** 選んだ選択肢（選択肢のまとまりごとに、選んだ名前の並び） */
export type OptionSelections = Record<string, string[]>;

export const MENU_OPTION_SETS = menuJson.optionSets as Record<string, MenuOptionSet>;
export const MENU_CATEGORIES = menuJson.categories as MenuCategoryDef[];

/** 商品の定義を slug で引く（分類名つき） */
const ITEM_BY_SLUG = new Map(
  MENU_CATEGORIES.flatMap((category) =>
    category.groups.flatMap((group) => group.items.map((item) => [item.slug, { ...item, category: category.name }] as const)),
  ),
);

/** slug から商品の定義を返す */
export function findMenuItem(slug: string) {
  return ITEM_BY_SLUG.get(slug) ?? null;
}

/** 選択肢が売り切れの単品にあたるか */
export function isChoiceSoldOut(key: string, choice: string, soldOutSlugs: ReadonlySet<string>): boolean {
  const set = MENU_OPTION_SETS[key];
  const index = set?.choices.indexOf(choice) ?? -1;
  const slug = index >= 0 ? set.slugs?.[index] : undefined;
  return slug ? soldOutSlugs.has(slug) : false;
}

/** 選んだ選択肢を確かめて「味：塩 / ドリンク：コーラ」の形にする（不正・売り切れなら例外） */
export function buildOptionLabel(
  slug: string,
  selections: OptionSelections | undefined,
  soldOutSlugs: ReadonlySet<string> = new Set(),
): string | null {
  const item = findMenuItem(slug);
  const keys = item?.options ?? [];
  if (keys.length === 0) return null;

  const parts = keys.map((key) => {
    const set = MENU_OPTION_SETS[key];
    const picked = selections?.[key] ?? [];
    const need = set.pick ?? 1;
    const unique = new Set(picked);
    if (picked.length !== need || unique.size !== need || picked.some((p) => !set.choices.includes(p))) {
      throw new Error(`${item?.name ?? '商品'}の「${set.label}」を選び直してください`);
    }
    const soldOut = picked.find((p) => isChoiceSoldOut(key, p, soldOutSlugs));
    if (soldOut) throw new Error(`申し訳ありません。「${soldOut}」は売り切れました`);
    return `${set.label}：${picked.join('・')}`;
  });
  return parts.join(' / ');
}
