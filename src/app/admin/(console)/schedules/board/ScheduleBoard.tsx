'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { adminRoutes } from '@/lib/admin/routes';
import { saveScheduleBoard } from '../actions';
import { BOARD_END, BOARD_START, BOARD_STEP, clampStart, findConflicts, minuteLabel, snapMinute } from '../board';
import type { BoardMovie, BoardScreening } from '../queries';
import { OCCUPANCY_DAYS } from '@/lib/movies/scheduleBuilder';
import styles from './board.module.css';

/** 1分あたりの横幅（px） */
const PX_PER_MIN = 1.2;
const TRACK_WIDTH = (BOARD_END - BOARD_START) * PX_PER_MIN;
const HOURS = Array.from({ length: (BOARD_END - BOARD_START) / 60 }, (_, i) => BOARD_START / 60 + i);

interface Item {
  key: string;
  /** 追加した上映は映画ID、既存は上映ID の元になる映画ID */
  movieId: string;
  title: string;
  screenId: string;
  start: number;
  duration: number;
  locked: boolean;
  isNew: boolean;
  rate: string;
  /** 埋まり具合（0〜1）。追加した上映は null */
  fill: number | null;
}

interface Drag {
  key: string;
  x: number;
  start: number;
}

/** 作品一覧からのドラッグ（x・y は画面上のポインター位置） */
interface PaletteDrag {
  movie: BoardMovie;
  x: number;
  y: number;
  moved: boolean;
}

/** 割合を % の表記にする（10%未満は小数1桁まで） */
function percent(value: number): string {
  const p = value * 100;
  return `${p > 0 && p < 10 ? Math.round(p * 10) / 10 : Math.round(p)}%`;
}

/** 埋まり具合の段階（色分け用） */
function fillLevel(value: number): 'low' | 'mid' | 'high' {
  if (value >= 0.7) return 'high';
  if (value >= 0.3) return 'mid';
  return 'low';
}

/** 既存の上映を画面の項目にする */
function toItem(s: BoardScreening): Item {
  return {
    key: s.id,
    movieId: s.movieId,
    title: s.title,
    screenId: s.screenId,
    start: s.start,
    duration: s.duration,
    locked: s.locked,
    isNew: false,
    rate: `${s.reservedSeats}/${s.capacity}席`,
    fill: s.capacity > 0 ? s.reservedSeats / s.capacity : null,
  };
}

/** 並べ替えモードのタイムライン（ドラッグで時刻・スクリーンを変え、作品一覧から追加する） */
export default function ScheduleBoard({
  date,
  theater,
  editable,
  screens,
  screenings,
  movies,
}: {
  date: string;
  theater: string;
  editable: boolean;
  screens: { id: string; name: string; seatCount: number }[];
  screenings: BoardScreening[];
  movies: BoardMovie[];
}) {
  const router = useRouter();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();
  const [items, setItems] = useState<Item[]>(() => screenings.map(toItem));
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const dragRef = useRef<Drag | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const nextKey = useRef(1);
  const [paletteDrag, setPaletteDrag] = useState<PaletteDrag | null>(null);
  const paletteRef = useRef<PaletteDrag | null>(null);
  // クリックで選んだ作品（スクリーンをクリックするとそこに追加）
  const [armed, setArmed] = useState<BoardMovie | null>(null);

  const original = useMemo(() => new Map(screenings.map((s) => [s.id, s])), [screenings]);
  const conflicts = useMemo(() => findConflicts(items), [items]);
  const moves = items.filter((i) => {
    const o = original.get(i.key);
    return !i.isNew && o && (o.screenId !== i.screenId || o.start !== i.start);
  });
  const adds = items.filter((i) => i.isNew);
  const changed = moves.length + adds.length > 0;

  /** 項目を書き換え、入力途中にする */
  const update = (key: string, patch: Partial<Item>) => {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    setDirty(true);
    setError('');
  };

  /** 画面の縦位置にあるスクリーンの ID（なければ null） */
  const screenAt = (clientY: number): string | null => {
    for (const [id, el] of rowRefs.current) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.bottom) return id;
    }
    return null;
  };

  /** ドラッグを始める */
  const onPointerDown = (e: PointerEvent<HTMLButtonElement>, item: Item) => {
    setSelected(item.key);
    if (!editable || item.locked || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { key: item.key, x: e.clientX, start: item.start };
  };

  /** ドラッグ中：横で時刻、縦でスクリーンを変える */
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>, item: Item) => {
    const drag = dragRef.current;
    if (!drag || drag.key !== item.key) return;
    const start = clampStart(snapMinute(drag.start + (e.clientX - drag.x) / PX_PER_MIN), item.duration);
    const screenId = screenAt(e.clientY) ?? item.screenId;
    if (start !== item.start || screenId !== item.screenId) update(item.key, { start, screenId });
  };

  /** ドラッグを終える */
  const onPointerUp = () => {
    dragRef.current = null;
  };

  /** キーボードで動かす（←→ で5分、Shift で30分、↑↓ でスクリーン、Delete で追加分を消す） */
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, item: Item) => {
    if (!editable || item.locked) return;
    const step = e.shiftKey ? 30 : BOARD_STEP;
    const index = screens.findIndex((s) => s.id === item.screenId);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      update(item.key, { start: clampStart(item.start + (e.key === 'ArrowLeft' ? -step : step), item.duration) });
    } else if (e.key === 'ArrowUp' && index > 0) {
      update(item.key, { screenId: screens[index - 1].id });
    } else if (e.key === 'ArrowDown' && index < screens.length - 1) {
      update(item.key, { screenId: screens[index + 1].id });
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && item.isNew) {
      remove(item.key);
    } else {
      return;
    }
    e.preventDefault();
  };

  /** 追加した上映を取り消す */
  const remove = (key: string) => {
    setItems((list) => list.filter((i) => i.key !== key));
    setDirty(true);
  };

  /** 画面上の位置に作品の上映を追加する（スクリーンの外なら何もしない） */
  const addAt = (movie: BoardMovie, clientX: number, clientY: number) => {
    const screenId = screenAt(clientY);
    const track = screenId ? rowRefs.current.get(screenId) : undefined;
    if (!editable || !screenId || !track) return;
    const rect = track.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right) return;
    const start = clampStart(snapMinute(BOARD_START + (clientX - rect.left) / PX_PER_MIN), movie.duration);
    const key = `new-${nextKey.current++}`;
    setItems((list) => [
      ...list,
      { key, movieId: movie.id, title: movie.title, screenId, start, duration: movie.duration, locked: false, isNew: true, rate: '', fill: null },
    ]);
    setSelected(key);
    setDirty(true);
    setError('');
  };

  /** クリックした作品を選ぶ（選択中の作品をもう一度押したら解除） */
  const armedRef = useRef<BoardMovie | null>(null);
  armedRef.current = armed;
  /** 同じ作品をもう一度押したら選択を外す */
  const armedNow = (movie: BoardMovie) => (armedRef.current?.id === movie.id ? null : movie);

  // 作品一覧からのドラッグ中は、画面全体でポインターを追う
  const dragging = paletteDrag !== null;
  useEffect(() => {
    if (!dragging) return;
    /** ポインターの位置を記録する */
    const onMove = (e: globalThis.PointerEvent) => {
      const d = paletteRef.current;
      if (!d) return;
      const next = { ...d, x: e.clientX, y: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 };
      paletteRef.current = next;
      setPaletteDrag(next);
    };
    /** 離した位置に追加する。動かさずに離したらクリックとして作品を選ぶ */
    const onUp = (e: globalThis.PointerEvent) => {
      const d = paletteRef.current;
      paletteRef.current = null;
      setPaletteDrag(null);
      if (!d) return;
      if (d.moved) addAt(d.movie, e.clientX, e.clientY);
      else setArmed(armedNow(d.movie));
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    // addAt は毎回作り直されるが、ドラッグの開始・終了でだけ付け替えればよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  /** クリックで選んだ作品を、クリックした位置に追加する */
  const onTrackClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!armed || e.target !== e.currentTarget) return;
    addAt(armed, e.clientX, e.clientY);
    setArmed(null);
  };

  /** 変更を取り消して読み込んだ状態に戻す */
  const reset = () => {
    setItems(screenings.map(toItem));
    setDirty(false);
    setError('');
  };

  /** 変更をまとめて保存する */
  const save = () => {
    startTransition(async () => {
      const result = await saveScheduleBoard({
        date,
        theater,
        moves: moves.map((i) => ({ id: i.key, screenId: i.screenId, start: i.start })),
        adds: adds.map((i) => ({ movieId: i.movieId, screenId: i.screenId, start: i.start })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDirty(false);
      router.replace(`${adminRoutes.scheduleBoard({ theater, date })}&msg=I0001`);
      router.refresh();
    });
  };

  return (
    <div className={styles.board}>
      {error && <Message kind="error" text={error} onClose={() => setError('')} />}
      {!editable && <Message kind="info" text="過去の日付は閲覧のみです。" />}

      {editable && (
        <div className={styles.toolbar}>
          <p className={styles.help}>
            上映をドラッグすると時刻（5分刻み）とスクリーンを変えられます。下の作品は、スクリーンへドラッグするか、クリックしてから置く場所をクリックすると追加できます。
            予約のある上映（灰色）は動かせません。
          </p>
          <span className={styles.summary}>
            移動 {moves.length} 件・追加 {adds.length} 件{conflicts.size > 0 && <strong className={styles.conflictText}>・重なり {conflicts.size} 件</strong>}
          </span>
          <button type="button" className="adm-btn" onClick={reset} disabled={!changed || pending}>
            元に戻す
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={save} disabled={!changed || conflicts.size > 0 || pending}>
            {pending ? '保存中…' : '保存'}
          </button>
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.scroller}>
          <div className={styles.grid} style={{ width: TRACK_WIDTH + 110 }}>
            <div className={styles.axis}>
              <div className={styles.corner}>スクリーン</div>
              <div className={styles.hours} style={{ width: TRACK_WIDTH }}>
                {HOURS.map((h) => (
                  <span key={h} className={styles.hour} style={{ left: (h * 60 - BOARD_START) * PX_PER_MIN }}>
                    {minuteLabel(h * 60)}
                  </span>
                ))}
              </div>
            </div>

            {screens.map((screen) => (
              <div key={screen.id} className={styles.row}>
                <div className={styles.rowLabel}>
                  {screen.name}
                  <span className={styles.seats}>{screen.seatCount}席</span>
                </div>
                <div
                  className={styles.track}
                  style={{ width: TRACK_WIDTH }}
                  ref={(el) => {
                    if (el) rowRefs.current.set(screen.id, el);
                    else rowRefs.current.delete(screen.id);
                  }}
                  onClick={onTrackClick}
                >
                  {HOURS.map((h) => (
                    <span key={h} className={styles.gridLine} style={{ left: (h * 60 - BOARD_START) * PX_PER_MIN }} />
                  ))}
                  {items
                    .filter((i) => i.screenId === screen.id)
                    .map((item) => {
                      const className = [
                        styles.block,
                        item.locked ? styles.blockLocked : '',
                        item.isNew ? styles.blockNew : '',
                        moves.includes(item) ? styles.blockMoved : '',
                        conflicts.has(item.key) ? styles.blockConflict : '',
                        selected === item.key ? styles.blockSelected : '',
                      ].join(' ');
                      const range = `${minuteLabel(item.start)}〜${minuteLabel(item.start + item.duration)}`;
                      const left = (item.start - BOARD_START) * PX_PER_MIN;
                      const width = item.duration * PX_PER_MIN;
                      return (
                        <span key={item.key}>
                          <button
                            type="button"
                            className={className}
                            style={{ left, width }}
                            title={`${item.title}　${range}${item.rate ? `　予約 ${item.rate}` : ''}${item.fill !== null ? `（${percent(item.fill)}）` : ''}${item.locked ? '（予約ありのため移動不可）' : ''}`}
                            aria-label={`${item.title} ${range}${item.locked ? ' 予約あり' : ''}`}
                            onPointerDown={(e) => onPointerDown(e, item)}
                            onPointerMove={(e) => onPointerMove(e, item)}
                            onPointerUp={onPointerUp}
                            onPointerCancel={onPointerUp}
                            onKeyDown={(e) => onKeyDown(e, item)}
                          >
                            <span className={styles.blockTime}>{range}</span>
                            <span className={styles.blockTitle}>{item.title}</span>
                            {item.fill !== null && (
                              <>
                                <span className={styles.blockRate}>{percent(item.fill)}</span>
                                <span className={styles.fillTrack} aria-hidden="true">
                                  <span className={`${styles.fillBar} ${styles[`fill_${fillLevel(item.fill)}`]}`} style={{ width: percent(item.fill) }} />
                                </span>
                              </>
                            )}
                          </button>
                          {item.isNew && editable && (
                            <button
                              type="button"
                              className={styles.remove}
                              style={{ left: left + width - 20 }}
                              aria-label={`${item.title}の追加を取り消す`}
                              onClick={() => remove(item.key)}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {editable && (
          <aside className={styles.palette} aria-label="上映できる作品">
            <h2 className={styles.paletteTitle}>上映できる作品</h2>
            {armed && <p className={styles.armedHint}>「{armed.title}」を置く場所のスクリーンをクリック</p>}
            {movies.length === 0 && <p className={styles.help}>このシアターで上映できる作品がありません。</p>}
            <ul className={styles.paletteList}>
              {movies.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`${styles.paletteItem} ${armed?.id === m.id ? styles.paletteItemArmed : ''}`}
                    aria-pressed={armed?.id === m.id}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      paletteRef.current = { movie: m, x: e.clientX, y: e.clientY, moved: false };
                      setPaletteDrag(paletteRef.current);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setArmed((a) => (a?.id === m.id ? null : m));
                      }
                    }}
                  >
                    <span className={styles.paletteName}>{m.title}</span>
                    <span className={styles.paletteMeta}>{m.duration}分</span>
                    <span
                      className={styles.paletteDemand}
                      title={m.recentRate === null ? '直近の上映実績なし' : `直近${OCCUPANCY_DAYS}日の埋まり具合 ${percent(m.recentRate)}・自動編成の回数 ×${m.demand}`}
                    >
                      {m.recentRate === null ? '実績なし' : `直近 ${percent(m.recentRate)}`}
                      {m.demand !== 1 && <span className={m.demand > 1 ? styles.demandUp : styles.demandDown}>×{m.demand}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
      {paletteDrag?.moved && (
        <div className={styles.ghost} style={{ left: paletteDrag.x + 8, top: paletteDrag.y + 8, width: paletteDrag.movie.duration * PX_PER_MIN }}>
          {paletteDrag.movie.title}
        </div>
      )}
    </div>
  );
}
