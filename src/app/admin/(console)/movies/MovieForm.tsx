'use client';

import Link from 'next/link';
import { useState, useTransition, type FormEvent } from 'react';
import CancelLink from '@/components/admin/CancelLink';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import Field from '@/components/admin/Field';
import ImagePicker from '@/components/admin/ImagePicker';
import { Message } from '@/components/admin/Message';
import { useUnsavedGuard } from '@/components/admin/UnsavedGuard';
import { AGE_RATINGS, GENRES, THEATER_TYPES, genreLabel } from '@/lib/admin/constants';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { POSTER_MAX_BYTES, validateMovie, type FieldErrors } from '@/lib/admin/validation';
import { createMovie, deleteMovie, updateMovie } from './actions';
import PersonPicker, { type PickedPerson } from './PersonPicker';
import { FORM_ERROR } from './shared';

export interface MovieFormInitial {
  title: string;
  genres: string[];
  runtime: string;
  releaseDate: string;
  ageRating: string;
  directors: PickedPerson[];
  cast: PickedPerson[];
  synopsis: string;
  trailerUrl: string;
  isPublic: boolean;
  theaterTypes: string[];
  screeningEndDate: string;
  posterUrl: string | null;
}

const SYNOPSIS_MAX = 1000;

/** 05 映画登録・06 映画編集で共通のフォーム。編集のときだけ登録済みの値と削除ボタンが出る */
export default function MovieForm({ mode, movieId, initial }: { mode: 'create' | 'edit'; movieId?: string; initial: MovieFormInitial }) {
  const confirm = useConfirm();
  const { setDirty } = useUnsavedGuard();
  const [pending, startTransition] = useTransition();

  const [title, setTitle] = useState(initial.title);
  const [genres, setGenres] = useState(initial.genres);
  const [runtime, setRuntime] = useState(initial.runtime);
  const [releaseDate, setReleaseDate] = useState(initial.releaseDate);
  const [ageRating, setAgeRating] = useState(initial.ageRating);
  const [directors, setDirectors] = useState(initial.directors);
  const [cast, setCast] = useState(initial.cast);
  const [synopsis, setSynopsis] = useState(initial.synopsis);
  const [trailerUrl, setTrailerUrl] = useState(initial.trailerUrl);
  const [isPublic, setIsPublic] = useState(initial.isPublic ? 'true' : 'false');
  const [theaterTypes, setTheaterTypes] = useState(initial.theaterTypes);
  const [screeningEndDate, setScreeningEndDate] = useState(initial.screeningEndDate);
  const [poster, setPoster] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  // 入力したら「入力途中」にする（キャンセル・メニュー・ログアウトで W0007 が出る）
  const touch = () => setDirty(true);

  const cancelHref = mode === 'edit' && movieId ? adminRoutes.movieDetail(movieId) : adminRoutes.movies();

  /** 入力値を送信用の FormData にする */
  const buildFormData = () => {
    const fd = new FormData();
    fd.set('title', title);
    genres.forEach((g) => fd.append('genres', g));
    fd.set('runtime', runtime);
    fd.set('releaseDate', releaseDate);
    fd.set('ageRating', ageRating);
    directors.forEach((p) => fd.append('directorIds', p.id));
    cast.forEach((p) => fd.append('castIds', p.id));
    fd.set('synopsis', synopsis);
    fd.set('trailerUrl', trailerUrl);
    fd.set('isPublic', isPublic);
    theaterTypes.forEach((t) => fd.append('theaterTypes', t));
    fd.set('screeningEndDate', screeningEndDate);
    if (poster) fd.set('poster', poster);
    return fd;
  };

  /** 入力チェックのうえ確認して保存する */
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateMovie({
      title,
      genres,
      runtime,
      releaseDate,
      ageRating,
      directorIds: directors.map((p) => p.id),
      castIds: cast.map((p) => p.id),
      synopsis,
      trailerUrl,
      isPublic,
      theaterTypes,
      screeningEndDate,
      hasPoster: !!poster || !!initial.posterUrl,
    });
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // 保存して移動するときは確認を出さない
    setDirty(false);
    startTransition(async () => {
      const result = mode === 'create' ? await createMovie(buildFormData()) : await updateMovie(movieId!, buildFormData());
      // 成功すると redirect されるので、ここに来るのはサーバー側のエラーのとき
      setErrors(result.errors);
      setDirty(true);
    });
  };

  /** 確認のうえ映画を削除する */
  const onDelete = async () => {
    if (!(await confirm(msg('W0009', '映画'), { danger: true, okLabel: '削除' }))) return;
    setDirty(false);
    startTransition(async () => {
      const result = await deleteMovie(movieId!);
      setErrors(result.errors);
    });
  };

  /** 上映シアターの選択を切り替える */
  const toggleTheater = (t: string, checked: boolean) => {
    setTheaterTypes(checked ? [...theaterTypes, t] : theaterTypes.filter((x) => x !== t));
    touch();
  };

  /** ジャンルの選択を切り替える */
  const toggleGenre = (g: string, checked: boolean) => {
    setGenres(checked ? [...genres, g] : genres.filter((x) => x !== g));
    touch();
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      {errors[FORM_ERROR] && <Message kind="error" text={errors[FORM_ERROR]} />}

      <div className="adm-form-grid">
        <Field label="作品名" htmlFor="title" required error={errors.title} className="adm-span-2">
          <input
            id="title"
            className="adm-input"
            value={title}
            maxLength={100}
            aria-invalid={!!errors.title}
            onChange={(e) => {
              setTitle(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field label="年齢区分" required error={errors.ageRating}>
          <div className="adm-choices" role="radiogroup" aria-label="年齢区分">
            {AGE_RATINGS.map((r) => (
              <label key={r.value} className="adm-choice">
                <input
                  type="radio"
                  name="ageRating"
                  value={r.value}
                  checked={ageRating === r.value}
                  onChange={() => {
                    setAgeRating(r.value);
                    touch();
                  }}
                />
                {r.label}
              </label>
            ))}
          </div>
        </Field>

        <Field label="ジャンル" required error={errors.genres} className="adm-span-all">
          <div className="adm-choices">
            {GENRES.map((g) => (
              <label key={g} className="adm-choice">
                <input type="checkbox" checked={genres.includes(g)} onChange={(e) => toggleGenre(g, e.target.checked)} />
                {genreLabel(g)}
              </label>
            ))}
          </div>
        </Field>

        <Field label="上映時間（分）" htmlFor="runtime" required error={errors.runtime}>
          <input
            id="runtime"
            className="adm-input"
            inputMode="numeric"
            value={runtime}
            aria-invalid={!!errors.runtime}
            onChange={(e) => {
              setRuntime(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field
          label="公開日"
          htmlFor="releaseDate"
          required
          error={errors.releaseDate}
          hint="映画の公開日です。上映枠はこの日より前には登録できません。"
        >
          <input
            id="releaseDate"
            type="date"
            className="adm-input"
            value={releaseDate}
            aria-invalid={!!errors.releaseDate}
            onChange={(e) => {
              setReleaseDate(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field
          label="上映終了日"
          htmlFor="screeningEndDate"
          error={errors.screeningEndDate}
          hint="空欄なら終了日なし。自動編成はこの日まで上映回を組みます。"
        >
          <input
            id="screeningEndDate"
            type="date"
            className="adm-input"
            value={screeningEndDate}
            aria-invalid={!!errors.screeningEndDate}
            onChange={(e) => {
              setScreeningEndDate(e.target.value);
              touch();
            }}
          />
        </Field>

        <Field
          label="上映シアター"
          error={errors.theaterTypes}
          hint="選んだシアターのスクリーンに、公開日から自動で上映回が組まれます。選ばなければ自動編成しません。"
          className="adm-span-all"
        >
          <div className="adm-choices">
            {THEATER_TYPES.map((t) => (
              <label key={t.value} className="adm-choice">
                <input type="checkbox" checked={theaterTypes.includes(t.value)} onChange={(e) => toggleTheater(t.value, e.target.checked)} />
                {t.label}
              </label>
            ))}
          </div>
        </Field>

        <Field label="公開状態" required error={errors.isPublic}>
          <div className="adm-choices" role="radiogroup" aria-label="公開状態">
            {[
              ['true', '公開'],
              ['false', '非公開'],
            ].map(([value, label]) => (
              <label key={value} className="adm-choice">
                <input
                  type="radio"
                  name="isPublic"
                  value={value}
                  checked={isPublic === value}
                  onChange={() => {
                    setIsPublic(value);
                    touch();
                  }}
                />
                {label}
              </label>
            ))}
          </div>
        </Field>

        <Field
          label="ポスター画像"
          htmlFor="poster"
          required
          error={errors.poster}
          hint="縦長（2:3）が目安です。"
          className="adm-span-all"
        >
          <ImagePicker
            id="poster"
            name="poster"
            currentUrl={initial.posterUrl}
            maxBytes={POSTER_MAX_BYTES}
            invalid={!!errors.poster}
            onSelect={(file) => {
              setPoster(file);
              setErrors((prev) => ({ ...prev, poster: '' }));
              touch();
            }}
            onInvalid={() => {
              setErrors((prev) => ({ ...prev, poster: msg('E0020') }));
            }}
          />
        </Field>

        <Field label="監督" required error={errors.directorIds} className="adm-span-2">
          <PersonPicker
            as="DIRECTOR"
            value={directors}
            invalid={!!errors.directorIds}
            onChange={(next) => {
              setDirectors(next);
              touch();
            }}
          />
          <Link className="adm-link" href={adminRoutes.personNew()} target="_blank">
            人物を新規登録（別タブで開く）
          </Link>
        </Field>

        <Field label="出演者" error={errors.castIds} hint="20名まで選べます。" className="adm-span-all">
          <PersonPicker
            as="ACTOR"
            value={cast}
            invalid={!!errors.castIds}
            onChange={(next) => {
              setCast(next);
              touch();
            }}
          />
        </Field>

        <Field label="あらすじ" htmlFor="synopsis" required error={errors.synopsis} className="adm-span-all">
          <textarea
            id="synopsis"
            className="adm-textarea"
            rows={6}
            value={synopsis}
            aria-invalid={!!errors.synopsis}
            onChange={(e) => {
              setSynopsis(e.target.value);
              touch();
            }}
          />
          <span className="adm-hint" style={{ textAlign: 'right' }}>
            残り{SYNOPSIS_MAX - synopsis.length}文字
          </span>
        </Field>

        <Field label="予告編URL" htmlFor="trailerUrl" error={errors.trailerUrl} hint="YouTube のURLを入力します。" className="adm-span-all">
          <input
            id="trailerUrl"
            className="adm-input"
            inputMode="url"
            value={trailerUrl}
            maxLength={255}
            aria-invalid={!!errors.trailerUrl}
            onChange={(e) => {
              setTrailerUrl(e.target.value);
              touch();
            }}
          />
        </Field>
      </div>

      <div className="adm-savebar">
        {mode === 'edit' && (
          <button type="button" className="adm-btn adm-btn--danger" disabled={pending} onClick={onDelete}>
            削除
          </button>
        )}
        <div className="adm-actions adm-savebar__end">
          <CancelLink href={cancelHref}>キャンセル</CancelLink>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={pending}>
            保存
          </button>
        </div>
      </div>
    </form>
  );
}
