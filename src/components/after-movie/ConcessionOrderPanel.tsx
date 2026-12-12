'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import shared from '@/styles/shared.module.css';
import s from './ConcessionOrderPanel.module.css';
import { formatYen } from '@/lib/reserveData';
import { buildOptionLabel, type MenuItemDef, type OptionSelections } from '@/lib/concessionMenu';
import ConcessionMenu, { type MenuProduct } from './ConcessionMenu';

interface PickupCounter {
  id: string;
  name: string;
  locationLabel: string;
  screenLabel: string;
}

interface CartLine {
  key: string;
  productId: string;
  slug: string;
  name: string;
  price: number;
  options?: OptionSelections;
  optionLabel: string | null;
  qty: number;
}

interface ConcessionOrderPanelProps {
  bookingId: string;
  fromScreenId?: string;
  /** 開発用：上映終了デモ */
  simulateEnd?: boolean;
  /** 見出し下の説明（省略時は鑑賞後向けの文） */
  lead?: ReactNode;
}

// 1行あたりの数の上限（注文 API と同じ）
const MAX_QTY = 10;

/** 館内フードの注文パネル */
export default function ConcessionOrderPanel({ bookingId, fromScreenId, simulateEnd, lead }: ConcessionOrderPanelProps) {
  const router = useRouter();
  const [products, setProducts] = useState<MenuProduct[] | null>(null);
  const [counters, setCounters] = useState<PickupCounter[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [pickupCounterId, setPickupCounterId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ pickupCode: string; locationLabel: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'menu' | 'confirm'>('menu');

  useEffect(() => {
    /** 商品と受け取りカウンターを読み込む */
    async function load() {
      const [productsRes, countersRes] = await Promise.all([
        fetch('/api/concession/products', { cache: 'no-store' }),
        fetch(
          `/api/concession/pickup-counters${fromScreenId ? `?fromScreenId=${fromScreenId}` : ''}`,
          { cache: 'no-store' },
        ),
      ]);
      const productsData = await productsRes.json();
      const countersData = await countersRes.json();
      setProducts(productsData.products ?? []);
      const loadedCounters = countersData.counters ?? [];
      setCounters(loadedCounters);
      if (loadedCounters[0]) setPickupCounterId(loadedCounters[0].id);
    }
    load();
  }, [fromScreenId]);

  const productBySlug = useMemo(() => new Map((products ?? []).map((p) => [p.slug, p])), [products]);

  const countBySlug = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const line of cart) counts[line.slug] = (counts[line.slug] ?? 0) + line.qty;
    return counts;
  }, [cart]);

  const total = cart.reduce((sum, line) => sum + line.price * line.qty, 0);
  const selectedCount = cart.reduce((sum, line) => sum + line.qty, 0);

  /** カートに1つ入れる（同じ商品・同じ選択肢なら数を足す） */
  const addToCart = (product: MenuProduct, item: MenuItemDef, options?: OptionSelections) => {
    const key = `${product.id}:${JSON.stringify(options ?? {})}`;
    setCart((prev) => {
      const found = prev.find((line) => line.key === key);
      if (found) {
        return prev.map((line) => (line.key === key ? { ...line, qty: Math.min(MAX_QTY, line.qty + 1) } : line));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          slug: item.slug,
          name: item.name,
          price: product.price,
          options,
          optionLabel: buildOptionLabel(item.slug, options),
          qty: 1,
        },
      ];
    });
  };

  /** カートの行の数を変える（0 で取り除く） */
  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => (line.key === key ? { ...line, qty: Math.min(MAX_QTY, line.qty + delta) } : line))
        .filter((line) => line.qty > 0),
    );
  };

  /** 選択肢のない商品を1つ減らす */
  const removeOne = (slug: string) => {
    const line = cart.find((l) => l.slug === slug);
    if (line) changeQty(line.key, -1);
  };

  /** メニューとカート確認を切り替えて、パネルの先頭を見せる */
  const goTo = (next: 'menu' | 'confirm') => {
    setStep(next);
    setError(null);
    document.getElementById('concession-order')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /** 注文を送信する */
  const submitOrder = async () => {
    if (submitting || cart.length === 0 || !pickupCounterId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/concession/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId,
          pickupCounterId,
          items: cart.map((line) => ({ productId: line.productId, quantity: line.qty, options: line.options })),
          simulateEnd: simulateEnd === true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '注文に失敗しました');
      setResult({
        pickupCode: data.order.pickupCode,
        locationLabel: data.order.pickupCounter.locationLabel,
      });
      setCart([]);
      setStep('menu');
      // 注文一覧を出しているページでは、新しい注文を反映する
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注文に失敗しました');
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <section className={s.panel} id="concession-order" role="status">
        <div className={s.receipt}>
          <div className={s.receiptHead}>ご注文を受け付けました</div>
          <div className={s.receiptLabel}>受け取り番号</div>
          <div className={s.receiptCode}>{result.pickupCode}</div>
          <div className={s.receiptPlace}>{result.locationLabel}</div>
          <p className={s.receiptNote}>カウンターでこの番号をお見せください。ご登録のメールアドレスにも注文内容をお送りしました。</p>
        </div>
        <div className={s.receiptActions}>
          <button type="button" className={shared.btn} onClick={() => setResult(null)}>
            追加で注文する
          </button>
          <Link href="/mypage/orders" className={shared.btn}>
            注文履歴を見る
          </Link>
        </div>
      </section>
    );
  }

  const counter = counters.find((c) => c.id === pickupCounterId);

  // カートの確認（受け取り場所を選んで注文を確定する）
  if (step === 'confirm' && cart.length > 0) {
    return (
      <section className={s.panel} id="concession-order">
        <div className={s.head}>
          <div className={shared.sectionHint}>Your Order</div>
          <h2 className={s.title}>ご注文内容の確認</h2>
          <p className={s.lead}>内容と受け取る場所を確かめて、注文を確定してください。</p>
        </div>

        <div className={s.block}>
          <h3 className={s.blockTitle}>
            <span className={s.blockNum}>1</span>カートの中身
          </h3>
          <ul className={s.cart}>
            {cart.map((line) => (
              <li key={line.key} className={s.cartLine}>
                <div className={s.cartText}>
                  <span className={s.cartName}>{line.name}</span>
                  {line.optionLabel && <span className={s.cartOptions}>{line.optionLabel}</span>}
                  <span className={s.cartUnit}>{formatYen(line.price)} × {line.qty}</span>
                </div>
                <span className={s.menuPrice}>{formatYen(line.price * line.qty)}</span>
                <span className={s.qty}>
                  <button
                    type="button"
                    aria-label={line.qty === 1 ? `${line.name}を取り消す` : `${line.name}を減らす`}
                    onClick={() => changeQty(line.key, -1)}
                  >
                    −
                  </button>
                  <span className={s.qtyValue}>{line.qty}</span>
                  <button
                    type="button"
                    aria-label={`${line.name}を増やす`}
                    onClick={() => changeQty(line.key, 1)}
                    disabled={line.qty >= MAX_QTY}
                  >
                    ＋
                  </button>
                </span>
              </li>
            ))}
            <li className={s.cartTotal}>
              <span>合計（{selectedCount}点）</span>
              <strong>{formatYen(total)}</strong>
            </li>
          </ul>
        </div>

        <div className={s.block}>
          <h3 className={s.blockTitle}>
            <span className={s.blockNum}>2</span>受け取る場所
          </h3>
          <div className={s.counters} role="radiogroup" aria-label="受取カウンター">
            {counters.map((c) => {
              const checked = c.id === pickupCounterId;
              return (
                <label key={c.id} className={`${s.counter}${checked ? ` ${s.counterChecked}` : ''}`}>
                  <input
                    type="radio"
                    name="pickup-counter"
                    value={c.id}
                    checked={checked}
                    onChange={() => setPickupCounterId(c.id)}
                    className={s.counterInput}
                  />
                  <span className={s.counterName}>{c.name}</span>
                  <span className={s.counterPlace}>{c.locationLabel}</span>
                </label>
              );
            })}
          </div>
        </div>

        {error && <p className={s.error}>{error}</p>}

        <div className={s.confirmActions}>
          <button type="button" className={s.textButton} onClick={() => goTo('menu')} disabled={submitting}>
            ← メニューに戻る
          </button>
          <button
            type="button"
            className={`${shared.btn} ${shared.btnSolid}`}
            disabled={submitting || !pickupCounterId}
            onClick={submitOrder}
          >
            {submitting ? '注文中…' : `${formatYen(total)}で注文を確定する`}
          </button>
        </div>
        <p className={s.payNote}>
          {counter ? `${counter.name}（${counter.locationLabel}）でお受け取りください。` : ''}
          お支払いはデモ用のモック決済です（実際の請求はありません）。
        </p>
      </section>
    );
  }

  return (
    <section className={s.panel} id="concession-order">
      <div className={s.head}>
        <div className={shared.sectionHint}>In-Theater Order</div>
        <h2 className={s.title}>館内フードを注文</h2>
        <p className={s.lead}>
          {lead ?? <>ロビーに並ばず、スクリーン入り口前の受取カウンターで受け取れます。</>}
        </p>
      </div>

      <p className={s.blockLead}>分類を開いて選んでください。味やドリンクを選ぶ商品は「選ぶ」から指定できます。</p>
      {products === null ? (
        <p className={s.muted}>メニューを読み込んでいます…</p>
      ) : (
        <ConcessionMenu
          productBySlug={productBySlug}
          countBySlug={countBySlug}
          onAdd={addToCart}
          onRemoveOne={removeOne}
        />
      )}

      <div className={s.checkout}>
        <div>
          <div className={s.checkoutLabel}>{selectedCount > 0 ? `カート ${selectedCount}点` : 'カートは空です'}</div>
          <div className={s.checkoutTotal}>{formatYen(total)}</div>
        </div>
        <button
          type="button"
          className={`${shared.btn} ${shared.btnSolid}`}
          disabled={selectedCount === 0}
          onClick={() => goTo('confirm')}
        >
          カートを確認する
        </button>
      </div>
    </section>
  );
}
