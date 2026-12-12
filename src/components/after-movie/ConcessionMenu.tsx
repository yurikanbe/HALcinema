'use client';

import { useMemo, useState } from 'react';
import { formatYen } from '@/lib/booking/reserveData';
import {
  isChoiceSoldOut,
  MENU_CATEGORIES,
  MENU_OPTION_SETS,
  type MenuItemDef,
  type OptionSelections,
} from '@/lib/concession/menu';
import s from './ConcessionOrderPanel.module.css';

export interface MenuProduct {
  id: string;
  slug: string;
  price: number;
  soldOut?: boolean;
}

interface ConcessionMenuProps {
  /** 販売中の商品（slug で引く） */
  productBySlug: Map<string, MenuProduct>;
  /** 商品ごとのカート内の数 */
  countBySlug: Record<string, number>;
  /** カートに入れる */
  onAdd: (product: MenuProduct, item: MenuItemDef, options?: OptionSelections) => void;
  /** 選択肢のない商品を1つ減らす */
  onRemoveOne: (slug: string) => void;
}

/** 開閉できる分類ごとのメニュー */
export default function ConcessionMenu({ productBySlug, countBySlug, onAdd, onRemoveOne }: ConcessionMenuProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [pickingSlug, setPickingSlug] = useState<string | null>(null);
  const [picked, setPicked] = useState<OptionSelections>({});

  const soldOutSlugs = useMemo(
    () => new Set([...productBySlug.values()].filter((p) => p.soldOut).map((p) => p.slug)),
    [productBySlug],
  );

  /** 分類を開く・閉じる */
  const toggleCategory = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** 選択肢を選ぶ画面を開く */
  const startPick = (slug: string) => {
    setPickingSlug(slug);
    setPicked({});
  };

  /** 選択肢を1つ選ぶ（2つ選ぶものは切り替え） */
  const choose = (key: string, choice: string) => {
    const need = MENU_OPTION_SETS[key].pick ?? 1;
    setPicked((prev) => {
      const current = prev[key] ?? [];
      if (need === 1) return { ...prev, [key]: [choice] };
      if (current.includes(choice)) return { ...prev, [key]: current.filter((c) => c !== choice) };
      if (current.length >= need) return prev;
      return { ...prev, [key]: [...current, choice] };
    });
  };

  return (
    <div className={s.accordion}>
      {MENU_CATEGORIES.map((category) => {
        const items = category.groups.flatMap((g) => g.items).filter((item) => productBySlug.has(item.slug));
        if (items.length === 0) return null;
        const open = openIds.has(category.id);
        const inCart = items.reduce((sum, item) => sum + (countBySlug[item.slug] ?? 0), 0);
        const panelId = `menu-${category.id}`;
        return (
          <section key={category.id} className={`${s.acc}${open ? ` ${s.accOpen}` : ''}`}>
            <button
              type="button"
              className={s.accHead}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => toggleCategory(category.id)}
            >
              <span className={s.accName}>{category.name}</span>
              <span className={s.accCount}>{items.length}品</span>
              {inCart > 0 && <span className={s.accBadge}>{inCart}点選択中</span>}
              <span className={s.accChevron} aria-hidden="true" />
            </button>

            {open && (
              <div id={panelId} className={s.accBody}>
                {category.note && <p className={s.accNote}>{category.note}</p>}
                {category.groups.map((group) => {
                  const groupItems = group.items.filter((item) => productBySlug.has(item.slug));
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group.name} className={s.group}>
                      <div className={s.groupHead}>
                        <span className={s.groupName}>{group.name}</span>
                        {group.note && <span className={s.groupNote}>{group.note}</span>}
                      </div>
                      <ul className={s.menu}>
                        {groupItems.map((item) => {
                          const product = productBySlug.get(item.slug)!;
                          const count = countBySlug[item.slug] ?? 0;
                          const hasOptions = (item.options?.length ?? 0) > 0;
                          const picking = pickingSlug === item.slug;
                          const ready = (item.options ?? []).every(
                            (key) => (picked[key]?.length ?? 0) === (MENU_OPTION_SETS[key].pick ?? 1),
                          );
                          return (
                            <li
                              key={item.slug}
                              className={`${s.menuItem}${count > 0 ? ` ${s.menuItemActive}` : ''}${product.soldOut ? ` ${s.menuItemSoldOut}` : ''}`}
                            >
                              <div className={s.menuRow}>
                                <div className={s.menuText}>
                                  <span className={s.menuName}>
                                    {item.name}
                                    {product.soldOut && <span className={s.soldOutTag}>売り切れ</span>}
                                  </span>
                                  {item.desc && <span className={s.menuDesc}>{item.desc}</span>}
                                </div>
                                <span className={s.menuPrice}>{formatYen(product.price)}</span>
                                {product.soldOut ? (
                                  <span className={s.soldOutNote}>ただいま販売していません</span>
                                ) : hasOptions ? (
                                  <button
                                    type="button"
                                    className={s.chooseBtn}
                                    aria-expanded={picking}
                                    onClick={() => (picking ? setPickingSlug(null) : startPick(item.slug))}
                                  >
                                    {picking ? '閉じる' : count > 0 ? `選ぶ（${count}）` : '選ぶ'}
                                  </button>
                                ) : (
                                  <span className={s.qty}>
                                    <button
                                      type="button"
                                      aria-label={`${item.name}を減らす`}
                                      onClick={() => onRemoveOne(item.slug)}
                                      disabled={count === 0}
                                    >
                                      −
                                    </button>
                                    <span className={s.qtyValue} aria-live="polite">
                                      {count}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`${item.name}を増やす`}
                                      onClick={() => onAdd(product, item)}
                                      disabled={count >= 10}
                                    >
                                      ＋
                                    </button>
                                  </span>
                                )}
                              </div>

                              {picking && (
                                <div className={s.picker}>
                                  {(item.options ?? []).map((key) => {
                                    const set = MENU_OPTION_SETS[key];
                                    const need = set.pick ?? 1;
                                    const current = picked[key] ?? [];
                                    return (
                                      <fieldset key={key} className={s.pickerSet}>
                                        <legend className={s.pickerLabel}>
                                          {set.label}
                                          <span className={s.pickerNeed}>
                                            {need > 1 ? `${need}つ選ぶ（${current.length}/${need}）` : '1つ選ぶ'}
                                          </span>
                                        </legend>
                                        <div className={s.chips}>
                                          {set.choices.map((choice) => {
                                            const on = current.includes(choice);
                                            const out = isChoiceSoldOut(key, choice, soldOutSlugs);
                                            return (
                                              <button
                                                key={choice}
                                                type="button"
                                                className={`${s.chip}${on ? ` ${s.chipOn}` : ''}`}
                                                aria-pressed={on}
                                                disabled={out}
                                                onClick={() => choose(key, choice)}
                                              >
                                                {choice}
                                                {out && '（売り切れ）'}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </fieldset>
                                    );
                                  })}
                                  <div className={s.pickerActions}>
                                    <button type="button" className={s.textButton} onClick={() => setPickingSlug(null)}>
                                      やめる
                                    </button>
                                    <button
                                      type="button"
                                      className={s.addBtn}
                                      disabled={!ready}
                                      onClick={() => {
                                        onAdd(product, item, picked);
                                        setPickingSlug(null);
                                      }}
                                    >
                                      カートに入れる
                                    </button>
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
