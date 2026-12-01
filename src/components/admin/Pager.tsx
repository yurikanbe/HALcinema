import Link from 'next/link';

/** ページ番号。hrefFor(page) でリンク先を作る（検索条件は URL に保持する） */
export default function Pager({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
  return (
    <nav className="adm-pager" aria-label="ページ">
      {pages.map((p) =>
        p === page ? (
          <span key={p} aria-current="page">
            {p}
          </span>
        ) : (
          <Link key={p} href={hrefFor(p)}>
            {p}
          </Link>
        ),
      )}
    </nav>
  );
}
