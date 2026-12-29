'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma, type AgeRating } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { MOVIES_CACHE_TAG } from '@/lib/movies/catalog';
import { AGE_RATINGS, GENRES, THEATER_TYPES } from '@/lib/admin/constants';
import { fromDateInputValue } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { saveImage } from '@/lib/admin/uploads';
import { FORM_ERROR, type ActionResult } from './shared';
import { isAcceptedImage, POSTER_MAX_BYTES, validateMovie, type FieldErrors, type MovieInput } from '@/lib/admin/validation';

// 映画の保存（05 登録 / 06 編集）

/** フォームの値を映画の入力値にする */
function readMovieForm(fd: FormData) {
  /** 項目の値を文字列で取り出す */
  const text = (key: string) => String(fd.get(key) ?? '');
  /** 複数選択の項目を配列で取り出す */
  const list = (key: string) => fd.getAll(key).map(String).filter(Boolean);
  const file = fd.get('poster');
  const poster = file instanceof File && file.size > 0 ? file : null;
  return {
    poster,
    values: {
      title: text('title'),
      genres: list('genres'),
      runtime: text('runtime'),
      releaseDate: text('releaseDate'),
      ageRating: text('ageRating'),
      directorIds: [...new Set(list('directorIds'))],
      castIds: [...new Set(list('castIds'))],
      synopsis: text('synopsis'),
      trailerUrl: text('trailerUrl'),
      isPublic: text('isPublic'),
      theaterTypes: [...new Set(list('theaterTypes'))],
      screeningEndDate: text('screeningEndDate'),
    },
  };
}

/** 入力チェック（クライアントと同じ validateMovie ＋ サーバーだけで確認できるもの） */
function checkMovie(values: Omit<MovieInput, 'hasPoster'>, poster: File | null, hasExistingPoster: boolean): FieldErrors {
  const errors = validateMovie({ ...values, hasPoster: !!poster || hasExistingPoster });
  if (poster && !isAcceptedImage(poster, POSTER_MAX_BYTES)) errors.poster = msg('E0020');
  // 選択肢にない値は受け付けない
  if (!errors.genres && values.genres.some((g) => !(GENRES as readonly string[]).includes(g))) errors.genres = msg('E0003', 'ジャンル');
  if (!errors.ageRating && !AGE_RATINGS.some((r) => r.value === values.ageRating)) errors.ageRating = msg('E0003', '年齢区分');
  if (!errors.releaseDate && !fromDateInputValue(values.releaseDate)) errors.releaseDate = msg('E0003', '公開日');
  if (values.theaterTypes.some((t) => !THEATER_TYPES.some((x) => x.value === t))) errors.theaterTypes = msg('E0003', '上映シアター');
  if (!errors.screeningEndDate && values.screeningEndDate && !fromDateInputValue(values.screeningEndDate)) {
    errors.screeningEndDate = msg('E0003', '上映終了日');
  }
  const ids = [...values.directorIds, ...values.castIds];
  if (ids.some((id) => !/^\d+$/.test(id))) errors[FORM_ERROR] = msg('E0003', '人物');
  return errors;
}

/** 監督・出演者として選ばれた人物がすべて存在するかを確認して返す */
async function resolveCreators(directorIds: string[], castIds: string[]) {
  const all = [...new Set([...directorIds, ...castIds])].map((id) => BigInt(id));
  const found = await prisma.creator.count({ where: { id: { in: all } } });
  return found === all.length;
}

/** 監督・出演者のひも付けの行を作る */
function creatorRows(directorIds: string[], castIds: string[]) {
  return [
    ...directorIds.map((id) => ({ creatorId: BigInt(id), role: 'DIRECTOR' as const })),
    ...castIds.map((id) => ({ creatorId: BigInt(id), role: 'ACTOR' as const })),
  ];
}

/** 予約画面の URL（/reserve?movieId=…）にも使う識別子。登録時に自動採番する */
function newSlug() {
  return `m-${randomBytes(4).toString('hex')}`;
}

/** 映画を登録する */
export async function createMovie(fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'movies.edit' });
  const { values, poster } = readMovieForm(fd);

  const errors = checkMovie(values, poster, false);
  if (Object.keys(errors).length > 0) return { errors };
  if (!(await resolveCreators(values.directorIds, values.castIds))) return { errors: { [FORM_ERROR]: msg('E0003', '人物') } };

  let id: bigint;
  try {
    const posterUrl = await saveImage(poster!, 'movies');
    // slug はユニーク。万一重なったら採番し直す
    for (let attempt = 0; ; attempt++) {
      try {
        const movie = await prisma.movie.create({
          data: {
            slug: newSlug(),
            titleJa: values.title.trim(),
            genres: values.genres,
            genre: values.genres[0],
            durationMinutes: Number(values.runtime),
            releaseDate: fromDateInputValue(values.releaseDate),
            screeningEndDate: values.screeningEndDate ? fromDateInputValue(values.screeningEndDate) : null,
            theaterTypes: values.theaterTypes,
            ageRating: values.ageRating as AgeRating,
            description: values.synopsis,
            trailerUrl: values.trailerUrl.trim() || null,
            posterImageUrl: posterUrl,
            isActive: values.isPublic === 'true',
            creators: { create: creatorRows(values.directorIds, values.castIds) },
          },
          select: { id: true },
        });
        id = movie.id;
        break;
      } catch (e) {
        const duplicated = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!duplicated || attempt >= 4) throw e;
      }
    }
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  await recordAudit(actor, {
    action: 'MOVIE_CREATE',
    targetType: 'movie',
    targetId: id.toString(),
    summary: `『${values.title.trim()}』を${values.isPublic === 'true' ? '公開' : '非公開'}で登録`,
  });

  revalidatePath(adminRoutes.movies());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.movieDetail(id)}?msg=I0001`);
}

/** 映画を更新する */
export async function updateMovie(idText: string, fd: FormData): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'movies.edit' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  const current = await prisma.movie.findUnique({ where: { id }, select: { posterImageUrl: true } });
  if (!current) return { errors: { [FORM_ERROR]: msg('E0006') } };

  const { values, poster } = readMovieForm(fd);
  const errors = checkMovie(values, poster, !!current.posterImageUrl);
  if (Object.keys(errors).length > 0) return { errors };
  if (!(await resolveCreators(values.directorIds, values.castIds))) return { errors: { [FORM_ERROR]: msg('E0003', '人物') } };

  try {
    const posterUrl = poster ? await saveImage(poster, 'movies') : current.posterImageUrl;
    await prisma.$transaction([
      prisma.movie.update({
        where: { id },
        data: {
          titleJa: values.title.trim(),
          genres: values.genres,
          genre: values.genres[0],
          durationMinutes: Number(values.runtime),
          releaseDate: fromDateInputValue(values.releaseDate),
          screeningEndDate: values.screeningEndDate ? fromDateInputValue(values.screeningEndDate) : null,
          theaterTypes: values.theaterTypes,
          ageRating: values.ageRating as AgeRating,
          description: values.synopsis,
          trailerUrl: values.trailerUrl.trim() || null,
          posterImageUrl: posterUrl,
          isActive: values.isPublic === 'true',
        },
      }),
      // 監督・出演者は入れ替える
      prisma.movieCreator.deleteMany({ where: { movieId: id } }),
      prisma.movieCreator.createMany({ data: creatorRows(values.directorIds, values.castIds).map((r) => ({ ...r, movieId: id })) }),
    ]);
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  await recordAudit(actor, { action: 'MOVIE_UPDATE', targetType: 'movie', targetId: idText, summary: `『${values.title.trim()}』の情報を更新` });

  revalidatePath(adminRoutes.movies());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.movieDetail(id)}?msg=I0001`);
}

// 削除（06 編集 / 07 詳細）

/** 上映枠があれば E0022。削除できたら I0002 付きで映画一覧へ */
export async function deleteMovie(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'movies.edit' });
  if (!/^\d+$/.test(idText)) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const id = BigInt(idText);

  try {
    if ((await prisma.screening.count({ where: { movieId: id } })) > 0) return { errors: { [FORM_ERROR]: msg('E0022') } };
    const deleted = await prisma.movie.delete({ where: { id }, select: { titleJa: true } });
    await recordAudit(actor, { action: 'MOVIE_DELETE', targetType: 'movie', targetId: idText, summary: `『${deleted.titleJa}』を削除` });
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }

  revalidatePath(adminRoutes.movies());
  revalidateTag(MOVIES_CACHE_TAG);
  redirect(`${adminRoutes.movies()}?msg=I0002`);
}

// 公開状態の切り替え（07 詳細）

/** 映画の公開・非公開を切り替える */
export async function setMoviePublic(idText: string, isPublic: boolean): Promise<{ ok: boolean }> {
  const actor = await requireAdminAction({ permission: 'movies.edit' });
  if (!/^\d+$/.test(idText)) return { ok: false };
  try {
    const movie = await prisma.movie.update({ where: { id: BigInt(idText) }, data: { isActive: isPublic }, select: { titleJa: true } });
    await recordAudit(actor, {
      action: 'MOVIE_VISIBILITY',
      targetType: 'movie',
      targetId: idText,
      summary: `『${movie.titleJa}』を${isPublic ? '公開' : '非公開'}に変更`,
    });
  } catch {
    return { ok: false };
  }
  revalidatePath(adminRoutes.movies());
  revalidateTag(MOVIES_CACHE_TAG);
  revalidatePath(adminRoutes.movieDetail(idText));
  return { ok: true };
}

// 人物の検索（監督・出演者の選択用）

export interface PersonOption {
  id: string;
  name: string;
  kana: string;
  role: 'DIRECTOR' | 'ACTOR' | 'BOTH';
}

/** 名前・ふりがなの部分一致。as を渡すと、その役割（監督／出演者）になれる人物だけに絞る */
export async function searchPeople(keyword: string, as?: 'DIRECTOR' | 'ACTOR'): Promise<PersonOption[]> {
  await requireAdminAction({ permission: 'movies.edit' });
  const word = keyword.trim().slice(0, 50);
  const rows = await prisma.creator.findMany({
    where: {
      ...(word ? { OR: [{ name: { contains: word, mode: 'insensitive' } }, { nameKana: { contains: word, mode: 'insensitive' } }] } : {}),
      ...(as ? { role: { in: [as, 'BOTH'] } } : {}),
    },
    orderBy: [{ nameKana: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    take: 20,
    select: { id: true, name: true, nameKana: true, role: true },
  });
  return rows.map((r) => ({ id: r.id.toString(), name: r.name, kana: r.nameKana ?? '', role: r.role }));
}
