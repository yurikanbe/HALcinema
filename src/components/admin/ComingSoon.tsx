import PageHeader from './PageHeader';

/**
 * まだ実装していない画面の仮ページ。担当者はこのファイルを呼んでいる page.tsx を書き換える。
 * URL とメニュー・画面遷移は先に通しておき、どの画面からでもたどれるようにしている。
 */
export default function ComingSoon({
  no,
  title,
  crumbs,
  spec,
  notes = [],
}: {
  no: string;
  title: string;
  crumbs?: { label: string; href?: string }[];
  spec: string;
  notes?: string[];
}) {
  return (
    <>
      <PageHeader title={title} crumbs={crumbs ?? [{ label: title }]} />
      <section className="adm-todo">
        <h2>この画面は未実装です</h2>
        <p className="adm-muted">画面設計書の内容に沿って、このファイルを置き換えてください。</p>
        <dl>
          <dt>画面No.</dt>
          <dd>{no}</dd>
          <dt>画面設計書</dt>
          <dd>{spec}</dd>
          {notes.map((n, i) => (
            <span key={i} style={{ display: 'contents' }}>
              <dt>{i === 0 ? 'メモ' : ''}</dt>
              <dd>{n}</dd>
            </span>
          ))}
        </dl>
      </section>
    </>
  );
}
