'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CREATOR_ROLE_LABEL } from '@/lib/admin/constants';
import { searchPeople, type PersonOption } from './actions';

export interface PickedPerson {
  id: string;
  name: string;
}

/**
 * 人物を検索して選ぶ入力（映画の監督・出演者）。選んだ人物は名前のチップで並ぶ。
 * 上限を超えても選べるようにしてある（超えたときのエラーは保存時の入力チェックで出す）。
 */
export default function PersonPicker({
  as,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  as: 'DIRECTOR' | 'ACTOR';
  value: PickedPerson[];
  onChange: (next: PickedPerson[]) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const inputId = useId();
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PersonOption[]>([]);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  // 入力のたびに少し待ってから検索する。古い検索結果は捨てる
  useEffect(() => {
    if (!open) return;
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      searchPeople(keyword, as)
        .then((rows) => {
          if (mine !== seq.current) return;
          setResults(rows);
          setFailed(false);
        })
        .catch(() => {
          if (mine === seq.current) setFailed(true);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [keyword, open, as]);

  const picked = new Set(value.map((p) => p.id));
  const candidates = results.filter((r) => !picked.has(r.id));

  return (
    <div style={{ position: 'relative' }}>
      {value.length > 0 && (
        <div className="adm-chips" style={{ marginBottom: 8 }}>
          {value.map((p) => (
            <span key={p.id} className="adm-chip">
              {p.name}
              <button type="button" aria-label={`${p.name}を外す`} onClick={() => onChange(value.filter((v) => v.id !== p.id))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        id={inputId}
        type="search"
        className="adm-input"
        placeholder="名前・ふりがなで検索"
        autoComplete="off"
        maxLength={50}
        value={keyword}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(e) => {
          setKeyword(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          // Enter でフォームが送信されないようにする
          if (e.key === 'Enter') e.preventDefault();
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (
        <ul
          role="listbox"
          aria-label="検索結果"
          style={{
            position: 'absolute',
            zIndex: 20,
            left: 0,
            right: 0,
            margin: '2px 0 0',
            padding: 0,
            listStyle: 'none',
            maxHeight: 220,
            overflowY: 'auto',
            background: '#fff',
            border: '1px solid var(--adm-line)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
          }}
        >
          {failed ? (
            <li className="adm-muted" style={{ padding: '8px 10px' }}>
              検索に失敗しました。もう一度入力してください。
            </li>
          ) : candidates.length === 0 ? (
            <li className="adm-muted" style={{ padding: '8px 10px' }}>
              該当する人物がいません
            </li>
          ) : (
            candidates.map((c) => (
              <li key={c.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  className="adm-link"
                  style={{ display: 'flex', width: '100%', gap: 10, padding: '7px 10px', textAlign: 'left', color: 'inherit' }}
                  // blur より先に選べるよう mousedown で処理する
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange([...value, { id: c.id, name: c.name }]);
                    setKeyword('');
                  }}
                >
                  <span>{c.name}</span>
                  <span className="adm-muted">{c.kana}</span>
                  <span className="adm-muted" style={{ marginLeft: 'auto' }}>
                    {CREATOR_ROLE_LABEL[c.role]}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
