'use client';

import { useId, useState } from 'react';

/**
 * 作品の検索つきプルダウン。入力した文字で候補が絞られ、候補と一致したらその作品で検索する。
 * フォームには movieId（空なら絞り込みなし）が入る。
 */
export default function MovieCombobox({ movies, defaultMovieId }: { movies: { id: string; title: string }[]; defaultMovieId: string }) {
  const listId = useId();
  const [text, setText] = useState(movies.find((m) => m.id === defaultMovieId)?.title ?? '');
  const matched = movies.find((m) => m.title === text.trim());

  return (
    <>
      <input
        id="movie-search"
        className="adm-input"
        list={listId}
        value={text}
        placeholder="作品名で検索（すべて）"
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
      />
      <datalist id={listId}>
        {movies.map((m) => (
          <option key={m.id} value={m.title} />
        ))}
      </datalist>
      <input type="hidden" name="movieId" value={matched?.id ?? ''} />
    </>
  );
}
