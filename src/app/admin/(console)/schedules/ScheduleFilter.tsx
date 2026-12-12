'use client';

import { adminRoutes } from '@/lib/admin/routes';

/** 週カレンダーの日付・映画の絞り込み（選んだらすぐ表示を切り替える） */
export default function ScheduleFilter({
  screenId,
  week,
  movieId,
  movies,
}: {
  screenId?: string;
  week: string;
  movieId: string;
  movies: { id: string; title: string }[];
}) {
  return (
    <form method="get" action={adminRoutes.schedules()} className="adm-search" style={{ margin: 0 }}>
      {screenId && <input type="hidden" name="screen" value={screenId} />}
      <div className="adm-field">
        <label className="adm-label" htmlFor="week">
          日付を選ぶ
        </label>
        <input
          id="week"
          name="week"
          type="date"
          className="adm-input"
          defaultValue={week}
          onChange={(e) => {
            // 年を入力している途中（0002 年など）は送らない
            if (/^(19|20)\d{2}-/.test(e.target.value)) e.target.form?.requestSubmit();
          }}
        />
      </div>
      <div className="adm-field">
        <label className="adm-label" htmlFor="movie">
          映画で絞り込み
        </label>
        <select id="movie" name="movie" className="adm-select" defaultValue={movieId} onChange={(e) => e.target.form?.requestSubmit()}>
          <option value="">すべて</option>
          {movies.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>
    </form>
  );
}
