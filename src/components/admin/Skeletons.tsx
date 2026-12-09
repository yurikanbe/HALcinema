import type { ReactNode } from 'react';
import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';

/**
 * 管理画面の読み込み中に出す骨組みの部品。
 * 本物の画面と同じ adm- クラスで組むので、読み込みが終わっても位置がずれない。
 * 見出し・表の列名・入力欄のラベルなど、データによらない文字はそのまま表示する。
 */

/** 行ごとに少しずつ幅を変える（同じ幅が並ぶと不自然に見えるため） */
const vary = (i: number, widths: string[]) => widths[i % widths.length];

/** 画面全体（パンくず・タイトル＋本文）。crumbs の null は名前など読み込み待ちの部分 */
export function AdminPageSk({
  title,
  crumbs = [],
  actions = 0,
  children,
}: {
  title: string;
  crumbs?: (string | null)[];
  /** 右上のボタンの数 */
  actions?: number;
  children: ReactNode;
}) {
  return (
    <SkeletonRegion label={`${title}を読み込んでいます`}>
      <nav className="adm-crumbs" aria-hidden="true">
        <span>ホーム</span>
        {crumbs.map((c, i) => (
          <span key={i} style={{ display: 'contents' }}>
            <span>/</span>
            {c === null ? <Bone w={110} h={12} inline /> : <span>{c}</span>}
          </span>
        ))}
      </nav>
      <div className="adm-title-row">
        <h1 className="adm-title">{title}</h1>
        {actions > 0 && <div className="adm-actions">{repeat(actions, (i) => <Bone key={i} w={i === actions - 1 ? 104 : 76} h={38} r={2} />)}</div>}
      </div>
      {children}
    </SkeletonRegion>
  );
}

/** 一覧の検索条件。fields は [ラベル, 入力欄の幅] */
export function SearchSk({ fields, buttons = 2 }: { fields: [string, number][]; buttons?: number }) {
  return (
    <div className="adm-search" aria-hidden="true">
      {fields.map(([label, w]) => (
        <div key={label} className="adm-field">
          <span className="adm-label">{label}</span>
          <Bone w={w} h={38} r={2} />
        </div>
      ))}
      <div className="adm-actions">{repeat(buttons, (i) => <Bone key={i} w={i === 0 ? 72 : 64} h={38} r={2} />)}</div>
    </div>
  );
}

/** thumb：ポスター（縦長）／round：人物写真（丸）／badge：状態のバッジ／num：右寄せの数値 */
type CellKind = 'text' | 'thumb' | 'round' | 'badge' | 'num';

export type ColumnSk =
  | string
  | {
      label: string;
      kind?: CellKind;
      /** text のときの幅の候補 */
      widths?: string[];
    };

/** 一覧の表。列名はそのまま出し、行だけ骨組みにする */
export function TableSk({
  columns,
  rows = 8,
  count = false,
  pager = false,
}: {
  columns: ColumnSk[];
  rows?: number;
  /** 表の上の「n件」 */
  count?: boolean;
  /** 表の下のページ送り */
  pager?: boolean;
}) {
  const cols = columns.map((c) => (typeof c === 'string' ? { label: c } : c));
  return (
    <div aria-hidden="true">
      {count && (
        <div className="adm-count">
          <Bone w={64} h={12} inline />
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i} className={c.kind === 'num' ? 'num' : undefined}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {repeat(rows, (r) => (
              <tr key={r}>
                {cols.map((c, i) => (
                  <td key={i} className={c.kind === 'num' ? 'num' : undefined}>
                    <CellSk kind={c.kind} widths={c.widths} index={r + i} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pager && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 14 }}>
          {repeat(5, (i) => <Bone key={i} w={34} h={34} r={2} />)}
        </div>
      )}
    </div>
  );
}

function CellSk({ kind = 'text', widths, index }: { kind?: CellKind; widths?: string[]; index: number }) {
  switch (kind) {
    case 'thumb':
      return <Bone w={36} h={54} r={2} />;
    case 'round':
      return <Bone w={36} h={36} shape="circle" />;
    case 'badge':
      return <Bone w={vary(index, ['52px', '64px', '44px'])} h={20} shape="pill" />;
    case 'num':
      return <Bone w={vary(index, ['48px', '36px', '60px'])} h={12} style={{ marginLeft: 'auto' }} />;
    default:
      return <Bone w={vary(index, widths ?? ['72%', '88%', '56%', '80%', '64%'])} h={12} />;
  }
}

export interface FieldSk {
  label: string;
  /** 横に何列分使うか（adm-span-2 / adm-span-all） */
  span?: '2' | 'all';
  kind?: 'input' | 'textarea' | 'choices' | 'image' | 'picker';
  /** choices の選択肢の数 */
  choices?: number;
}

/** 入力フォーム。ラベルはそのまま出し、入力欄を骨組みにする */
export function FormSk({ fields, columns = 3, danger = false }: { fields: FieldSk[]; columns?: 2 | 3; danger?: boolean }) {
  return (
    <div aria-hidden="true">
      <div className={`adm-form-grid${columns === 2 ? ' adm-form-grid--2' : ''}`}>
        {fields.map((f) => (
          <div key={f.label} className={`adm-field${f.span ? ` adm-span-${f.span}` : ''}`}>
            <span className="adm-label">{f.label}</span>
            <FieldBodySk field={f} />
          </div>
        ))}
      </div>
      <SaveBarSk danger={danger} />
    </div>
  );
}

function FieldBodySk({ field }: { field: FieldSk }) {
  switch (field.kind) {
    case 'textarea':
      return <Bone w="100%" h={132} r={2} />;
    case 'choices':
      return (
        <div className="adm-choices">
          {repeat(field.choices ?? 3, (i) => (
            <span key={i} className="adm-choice">
              <Bone w={16} h={16} shape="circle" />
              <Bone w={vary(i, ['44px', '60px', '36px', '52px'])} h={12} />
            </span>
          ))}
        </div>
      );
    case 'image':
      return (
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <Bone w={120} h={180} r={2} />
          <Bone w={96} h={38} r={2} />
        </div>
      );
    case 'picker':
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {repeat(3, (i) => <Bone key={i} w={vary(i, ['84px', '104px', '72px'])} h={28} shape="pill" />)}
          <Bone w={88} h={28} r={2} />
        </div>
      );
    default:
      return <Bone w="100%" h={38} r={2} />;
  }
}

/** フォーム下部の保存ボタンの帯 */
export function SaveBarSk({ danger = false }: { danger?: boolean }) {
  return (
    <div className="adm-savebar" aria-hidden="true">
      {danger && <Bone w={72} h={38} r={2} />}
      <div className="adm-actions adm-savebar__end">
        <Bone w={84} h={38} r={2} />
        <Bone w={96} h={38} r={2} />
      </div>
    </div>
  );
}

/** KPI のタイル。ラベルはそのまま、数値を骨組みにする */
export function KpisSk({ labels }: { labels: string[] }) {
  return (
    <div className="adm-kpis" aria-hidden="true">
      {labels.map((label, i) => (
        <div key={label} className="adm-kpi">
          <div className="adm-kpi__label">{label}</div>
          <div className="adm-kpi__value">
            <Bone w={vary(i, ['96px', '72px', '120px', '84px'])} h={26} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 項目名と値の一覧（詳細画面）。値を骨組みにする。long は複数行の値 */
export function DlSk({ terms, long = [] }: { terms: string[]; long?: string[] }) {
  return (
    <dl className="adm-dl" aria-hidden="true">
      {terms.map((t, i) => (
        <div key={t} style={{ display: 'contents' }}>
          <dt>{t}</dt>
          <dd>
            {long.includes(t) ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <Bone w="100%" h={12} />
                <Bone w="94%" h={12} />
                <Bone w="58%" h={12} />
              </div>
            ) : (
              <Bone w={vary(i, ['38%', '24%', '46%', '30%'])} h={12} style={{ marginTop: 3 }} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
