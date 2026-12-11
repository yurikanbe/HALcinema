'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import shared from '@/styles/shared.module.css';
import s from './ConcessionOrderPanel.module.css';
import { formatYen } from '@/lib/reserveData';

interface Product {
  id: string;
  nameJa: string;
  category: string;
  price: number;
}

interface PickupCounter {
  id: string;
  name: string;
  locationLabel: string;
  screenLabel: string;
}

interface ConcessionOrderPanelProps {
  bookingId: string;
  fromScreenId?: string;
  /** 開発用：上映終了デモ */
  simulateEnd?: boolean;
  /** 見出し下の説明（省略時は鑑賞後向けの文） */
  lead?: ReactNode;
}

/** 館内フードの注文パネル */
export default function ConcessionOrderPanel({ bookingId, fromScreenId, simulateEnd, lead }: ConcessionOrderPanelProps) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [counters, setCounters] = useState<PickupCounter[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [pickupCounterId, setPickupCounterId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ pickupCode: string; locationLabel: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const total = useMemo(
    () =>
      products.reduce((sum, product) => {
        const qty = quantities[product.id] ?? 0;
        return sum + product.price * qty;
      }, 0),
    [products, quantities],
  );

  const selectedCount = useMemo(
    () => Object.values(quantities).reduce((sum, qty) => sum + qty, 0),
    [quantities],
  );

  /** 商品の数量を増減する */
  const adjustQty = (productId: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(5, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  };

  /** 注文を送信する */
  const submitOrder = async () => {
    if (submitting || selectedCount === 0 || !pickupCounterId) return;
    setSubmitting(true);
    setError(null);
    try {
      const items = Object.entries(quantities)
        .filter(([, qty]) => qty > 0)
        .map(([productId, quantity]) => ({ productId, quantity }));

      const res = await fetch('/api/concession/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId,
          pickupCounterId,
          items,
          simulateEnd: simulateEnd === true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '注文に失敗しました');
      setResult({
        pickupCode: data.order.pickupCode,
        locationLabel: data.order.pickupCounter.locationLabel,
      });
      setQuantities({});
      // 注文一覧を出しているページでは、新しい注文を反映する
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注文に失敗しました');
    } finally {
      setSubmitting(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const product of products) {
      const list = map.get(product.category) ?? [];
      list.push(product);
      map.set(product.category, list);
    }
    return [...map.entries()];
  }, [products]);

  if (result) {
    return (
      <section className={s.panel} id="concession-order" role="status">
        <div className={s.receipt}>
          <div className={s.receiptHead}>ご注文を受け付けました</div>
          <div className={s.receiptLabel}>受け取り番号</div>
          <div className={s.receiptCode}>{result.pickupCode}</div>
          <div className={s.receiptPlace}>{result.locationLabel}</div>
          <p className={s.receiptNote}>カウンターでこの番号をお見せください。番号は下の注文一覧でも確認できます。</p>
        </div>
        <div className={s.receiptActions}>
          <button type="button" className={shared.btn} onClick={() => setResult(null)}>
            追加で注文する
          </button>
        </div>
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

      <div className={s.block}>
        <h3 className={s.blockTitle}>
          <span className={s.blockNum}>1</span>受け取る場所
        </h3>
        <div className={s.counters} role="radiogroup" aria-label="受取カウンター">
          {counters.map((counter) => {
            const checked = counter.id === pickupCounterId;
            return (
              <label key={counter.id} className={`${s.counter}${checked ? ` ${s.counterChecked}` : ''}`}>
                <input
                  type="radio"
                  name="pickup-counter"
                  value={counter.id}
                  checked={checked}
                  onChange={() => setPickupCounterId(counter.id)}
                  className={s.counterInput}
                />
                <span className={s.counterName}>{counter.name}</span>
                <span className={s.counterPlace}>{counter.locationLabel}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className={s.block}>
        <h3 className={s.blockTitle}>
          <span className={s.blockNum}>2</span>メニュー
        </h3>
        {products.length === 0 && <p className={s.muted}>メニューを読み込んでいます…</p>}
        {grouped.map(([category, items]) => (
          <div key={category} className={s.category}>
            <div className={s.categoryName}>{category}</div>
            <ul className={s.menu}>
              {items.map((product) => {
                const qty = quantities[product.id] ?? 0;
                return (
                  <li key={product.id} className={`${s.menuItem}${qty > 0 ? ` ${s.menuItemActive}` : ''}`}>
                    <span className={s.menuName}>{product.nameJa}</span>
                    <span className={s.menuPrice}>{formatYen(product.price)}</span>
                    <span className={s.qty}>
                      <button
                        type="button"
                        aria-label={`${product.nameJa}を減らす`}
                        onClick={() => adjustQty(product.id, -1)}
                        disabled={qty === 0}
                      >
                        −
                      </button>
                      <span className={s.qtyValue} aria-live="polite">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`${product.nameJa}を増やす`}
                        onClick={() => adjustQty(product.id, 1)}
                        disabled={qty >= 5}
                      >
                        ＋
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {error && <p className={s.error}>{error}</p>}

      <div className={s.checkout}>
        <div>
          <div className={s.checkoutLabel}>{selectedCount > 0 ? `${selectedCount}点` : 'まだ選ばれていません'}</div>
          <div className={s.checkoutTotal}>{formatYen(total)}</div>
        </div>
        <button
          type="button"
          className={`${shared.btn} ${shared.btnSolid}`}
          disabled={submitting || selectedCount === 0 || !pickupCounterId}
          onClick={submitOrder}
        >
          {submitting ? '注文中…' : '注文する'}
        </button>
      </div>
      <p className={s.payNote}>お支払いはデモ用のモック決済です（実際の請求はありません）。</p>
    </section>
  );
}
