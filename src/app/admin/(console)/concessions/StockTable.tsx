'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';
import { restockAll, setSoldOut } from './actions';

export interface StockItem {
  id: string;
  name: string;
  price: number;
  soldOutAt: string | null;
}

export interface StockGroup {
  category: string;
  name: string;
  items: StockItem[];
}

type Filter = 'all' | 'soldOut';

/** 売り切れにした時刻を「12/11 14:05」にする */
function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tokyo',
  }).format(new Date(iso));
}

/** 館内フードの販売状況の一覧と切り替え */
export default function StockTable({ groups }: { groups: StockGroup[] }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(false);

  const all = groups.flatMap((g) => g.items);
  const soldOutCount = all.filter((i) => i.soldOutAt).length;
  const q = query.trim();

  const visible = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => (filter === 'all' || i.soldOutAt) && (!q || i.name.includes(q))),
    }))
    .filter((g) => g.items.length > 0);

  /** サーバーアクションを実行して一覧を読み直す */
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError('');
    setNotice(false);
    startTransition(async () => {
      const result = await action().catch(() => ({ ok: false as const, error: msg('E0006') }));
      if (!result.ok) return setError(result.error);
      setNotice(true);
      router.refresh();
    });
  };

  /** 1商品の販売状況を切り替える */
  const toggle = (item: StockItem) => run(() => setSoldOut([item.id], !item.soldOutAt));

  /** 小見出しの商品をまとめて売り切れにする */
  const soldOutGroup = async (group: StockGroup) => {
    const targets = group.items.filter((i) => !i.soldOutAt);
    if (targets.length === 0) return;
    if (!(await confirm(`「${group.name}」の${targets.length}品をすべて売り切れにしますか？`, { okLabel: '売り切れにする' }))) return;
    run(() => setSoldOut(targets.map((i) => i.id), true));
  };

  /** すべて販売再開する */
  const onRestockAll = async () => {
    if (!(await confirm(`売り切れの${soldOutCount}品をすべて販売再開しますか？`, { okLabel: '販売を再開する' }))) return;
    run(() => restockAll());
  };

  return (
    <>
      <div className="adm-kpis" style={{ marginBottom: 16 }}>
        <div className="adm-kpi">
          <div className="adm-kpi__label">販売中</div>
          <div className="adm-kpi__value">{all.length - soldOutCount}</div>
        </div>
        <div className="adm-kpi">
          <div className="adm-kpi__label">売り切れ</div>
          <div className="adm-kpi__value" style={soldOutCount > 0 ? { color: '#b42318' } : undefined}>
            {soldOutCount}
          </div>
        </div>
      </div>

      <div className="adm-search">
        <div className="adm-field">
          <label className="adm-label" htmlFor="stock-q">
            商品名
          </label>
          <input
            id="stock-q"
            className="adm-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="例：コーラ"
          />
        </div>
        <div className="adm-choices" role="radiogroup" aria-label="表示">
          <label className="adm-choice">
            <input type="radio" name="stock-filter" checked={filter === 'all'} onChange={() => setFilter('all')} />
            すべて
          </label>
          <label className="adm-choice">
            <input
              type="radio"
              name="stock-filter"
              checked={filter === 'soldOut'}
              onChange={() => setFilter('soldOut')}
            />
            売り切れのみ
          </label>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <button type="button" className="adm-btn" disabled={pending || soldOutCount === 0} onClick={onRestockAll}>
            すべて販売再開
          </button>
        </div>
      </div>

      {notice && <Message id="I0001" onClose={() => setNotice(false)} />}
      {error && <Message kind="error" text={error} onClose={() => setError('')} />}

      {visible.length === 0 ? (
        <p className="adm-empty">{msg('I0003')}</p>
      ) : (
        visible.map((group) => (
          <section key={`${group.category}-${group.name}`}>
            <div className="adm-title-row" style={{ margin: '22px 0 8px' }}>
              <h2 className="adm-section-title" style={{ margin: 0 }}>
                <span className="adm-muted" style={{ fontWeight: 400, fontSize: 13, marginRight: 8 }}>
                  {group.category}
                </span>
                {group.name}
              </h2>
              {group.items.some((i) => !i.soldOutAt) && (
                <button
                  type="button"
                  className="adm-btn adm-btn--small"
                  disabled={pending}
                  onClick={() => soldOutGroup(group)}
                >
                  まとめて売り切れ
                </button>
              )}
            </div>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>商品名</th>
                    <th className="num">価格</th>
                    <th>状態</th>
                    <th>売り切れにした日時</th>
                    <th aria-label="操作" />
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td className="num">¥{item.price.toLocaleString('ja-JP')}</td>
                      <td>
                        <span className={`adm-badge ${item.soldOutAt ? 'adm-badge--red' : 'adm-badge--blue'}`}>
                          {item.soldOutAt ? '売り切れ' : '販売中'}
                        </span>
                      </td>
                      <td>{item.soldOutAt ? formatWhen(item.soldOutAt) : '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={`adm-btn adm-btn--small${item.soldOutAt ? '' : ' adm-btn--danger'}`}
                          disabled={pending}
                          onClick={() => toggle(item)}
                        >
                          {item.soldOutAt ? '販売を再開' : '売り切れにする'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </>
  );
}
