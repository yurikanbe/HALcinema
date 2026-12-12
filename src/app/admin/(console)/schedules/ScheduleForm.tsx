'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { cancelScreening, createScreenings, updateScreening } from './actions';
import type { MovieOption, ScreenOption } from './queries';
import { WEEKDAY_LABELS, WEEKDAY_ORDER, endTimeLabel } from './time';
import { validateScreening } from './validation';

export interface ScheduleFormInitial {
  movieId: string;
  screenId: string;
  date: string;
  time: string;
}

/** 09 登録・10 編集で共通のフォーム（予約済みの枠は中止のみ） */
export default function ScheduleForm({
  mode,
  screeningId,
  movies,
  screens,
  initial,
  today,
  reservedSeats = 0,
  reservedBookingCount = 0,
  cancelled = false,
}: {
  mode: 'create' | 'edit';
  screeningId?: string;
  movies: MovieOption[];
  screens: ScreenOption[];
  initial: ScheduleFormInitial;
  today: string;
  reservedSeats?: number;
  reservedBookingCount?: number;
  cancelled?: boolean;
}) {
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();

  const [movieId, setMovieId] = useState(initial.movieId);
  const [screenId, setScreenId] = useState(initial.screenId);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [bulk, setBulk] = useState(false);
  const [endDate, setEndDate] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});

  const locked = mode === 'edit' && reservedSeats > 0;
  const readOnly = cancelled;
  const movie = movies.find((m) => m.id === movieId);
  /** 入力途中の印を付ける */
  const touch = () => setDirty(true);

  // 選べるスクリーンは稼働中のみ（編集では、いま登録されているスクリーンも残す）
  const screenChoices = useMemo(() => screens.filter((s) => s.status === 'ACTIVE' || s.id === initial.screenId), [screens, initial.screenId]);

  /** 入力チェックのうえ確認して保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const input = { movieId, screenId, date, time, bulk, endDate, weekdays };
    const found = validateScreening(input, {
      today,
      releaseDate: movie?.releaseDate ?? '',
      checkPast: mode === 'create' || date !== initial.date,
      checkStep: mode === 'create' || time !== initial.time,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createScreenings(input) : await updateScreening(screeningId!, input);
      // 成功すると一覧へ移動する。ここに来るのは重なり（E0033・E0034）などのとき
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ上映を中止する */
  const onCancelScreening = async () => {
    if (!(await confirm(msg('W0037', reservedBookingCount), { danger: true, okLabel: '中止する' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await cancelScreening(screeningId!);
      setErrors(result.errors);
    });
  };

  /** 曜日の選択を切り替える */
  const toggleWeekday = (d: number, checked: boolean) => {
    setWeekdays(checked ? [...weekdays, d] : weekdays.filter((x) => x !== d));
    touch();
  };

  const disabledMain = locked || readOnly;

  return (
    <form onSubmit={onSubmit} noValidate>
      {cancelled && <Message kind="warning" text="この上映は中止されています。変更できません。" />}
      {locked && !cancelled && <Message id="I0036" />}
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid adm-form-grid--2">
        <Field label="映画" htmlFor="movieId" required error={errors.movieId}>
          <select
            id="movieId"
            className="adm-select"
            value={movieId}
            disabled={disabledMain}
            aria-invalid={!!errors.movieId}
            onChange={(e) => {
              setMovieId(e.target.value);
              touch();
            }}
          >
            <option value="">選択してください</option>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>

        <Field label="映画プレビュー">
          {movie ? (
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              {movie.posterUrl ? <img className="adm-thumb" style={{ width: 60 }} src={movie.posterUrl} alt={`${movie.title}のポスター`} /> : <span className="adm-thumb" style={{ width: 60 }} />}
              <span>
                {movie.title}
                <br />
                <span className="adm-muted">上映時間 {movie.durationMinutes}分</span>
              </span>
            </div>
          ) : (
            <span className="adm-muted">映画を選ぶと表示されます</span>
          )}
        </Field>

        <Field label="スクリーン" htmlFor="screenId" required error={errors.screenId}>
          <select
            id="screenId"
            className="adm-select"
            value={screenId}
            disabled={disabledMain}
            aria-invalid={!!errors.screenId}
            onChange={(e) => {
              setScreenId(e.target.value);
              touch();
            }}
          >
            <option value="">選択してください</option>
            {screenChoices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.status === 'SUSPENDED' ? '（停止中）' : ''}
              </option>
            ))}
          </select>
        </Field>

        <Field label="上映日" htmlFor="date" required error={errors.date}>
          <input
            id="date"
            type="date"
            className="adm-input"
            value={date}
            disabled={disabledMain}
            aria-invalid={!!errors.date}
            onChange={(e) => {
              setDate(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field label="開始時刻" htmlFor="time" required error={errors.time} hint="5分刻みで入力します。">
          <input
            id="time"
            type="time"
            step={300}
            className="adm-input"
            value={time}
            disabled={disabledMain}
            aria-invalid={!!errors.time}
            onChange={(e) => {
              setTime(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field label="終了時刻" htmlFor="endTime" hint="開始時刻＋上映時間で自動表示します。">
          <input id="endTime" className="adm-input" readOnly disabled value={movie ? endTimeLabel(time, movie.durationMinutes) : ''} />
        </Field>

        {mode === 'create' && (
          <>
            <div className="adm-field adm-span-all">
              <label className="adm-choice">
                <input
                  type="checkbox"
                  checked={bulk}
                  onChange={(e) => {
                    setBulk(e.target.checked);
                    touch();
                  }}
                />
                複数日にまとめて登録
              </label>
            </div>
            {bulk && (
              <>
                <Field label="終了日" htmlFor="endDate" required error={errors.endDate}>
                  <input
                    id="endDate"
                    type="date"
                    className="adm-input"
                    value={endDate}
                    aria-invalid={!!errors.endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      touch();
                    }}
                  />
                </Field>
                <Field label="曜日" required error={errors.weekdays} hint="上映日から終了日までの、選んだ曜日すべてに同じ時刻で登録します。">
                  <div className="adm-choices">
                    {WEEKDAY_ORDER.map((d) => (
                      <label key={d} className="adm-choice">
                        <input type="checkbox" checked={weekdays.includes(d)} onChange={(e) => toggleWeekday(d, e.target.checked)} />
                        {WEEKDAY_LABELS[d]}
                      </label>
                    ))}
                  </div>
                </Field>
              </>
            )}
          </>
        )}
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && !cancelled && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onCancelScreening}>
            中止する
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={adminRoutes.schedules()}>{cancelled ? '一覧へ戻る' : 'キャンセル'}</CancelLink>
          {!locked && !readOnly && (
            <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
              {mode === 'create' ? '登録' : '保存'}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
