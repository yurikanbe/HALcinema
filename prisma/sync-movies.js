// movies.json の作品を DB に取り込む。DB にない作品は追加し、ある作品は空の項目だけ埋める（管理画面での変更は上書きしない）
const { PrismaClient } = require('@prisma/client');
const movies = require('../src/data/movies.json');

const prisma = new PrismaClient();

// movies.json の年齢区分の表記と DB の値
const AGE_RATING = { G: 'G', PG12: 'PG12', R15: 'R15', 'R15+': 'R15', R18: 'R18', 'R18+': 'R18' };

/** 監督名の一覧にする */
function toNames(value) {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map((name) => name.trim()).filter(Boolean);
}

/** 名前と役割から人物を探し、なければ作る */
async function findOrCreateCreator(name, role) {
  const roles = role === 'DIRECTOR' ? ['DIRECTOR', 'BOTH'] : ['ACTOR', 'BOTH'];
  const found = await prisma.creator.findFirst({ where: { name, role: { in: roles } }, select: { id: true } });
  if (found) return found.id;
  const created = await prisma.creator.create({ data: { name, role }, select: { id: true } });
  return created.id;
}

/** 監督・出演者のひも付けを足す（すでにある役割は足さない） */
async function addCreators(movieId, names, role) {
  for (const name of names) {
    const creatorId = await findOrCreateCreator(name, role);
    await prisma.movieCreator.upsert({
      where: { movieId_creatorId_role: { movieId, creatorId, role } },
      create: { movieId, creatorId, role },
      update: {},
    });
  }
}

/** 作品を1件取り込む。追加したら 'added'、空の項目を埋めたら 'filled' */
async function syncMovie(movie) {
  const ageRating = AGE_RATING[movie.rating] ?? 'G';
  const existing = await prisma.movie.findUnique({
    where: { slug: movie.id },
    select: {
      id: true,
      description: true,
      posterImageUrl: true,
      ageRating: true,
      creators: { select: { role: true } },
    },
  });

  if (!existing) {
    const created = await prisma.movie.create({
      data: {
        slug: movie.id,
        titleJa: movie.title,
        durationMinutes: movie.duration,
        releaseDate: new Date(`${movie.releaseDate}T00:00:00.000Z`),
        theaterTypes: movie.theaters,
        genre: movie.category,
        genres: [movie.category],
        ageRating,
        description: movie.description,
        posterImageUrl: movie.poster,
        normalPrice: 2000,
        secondMoviePrice: 1200,
        isActive: true,
      },
      select: { id: true },
    });
    await addCreators(created.id, toNames(movie.director), 'DIRECTOR');
    await addCreators(created.id, toNames(movie.cast), 'ACTOR');
    return 'added';
  }

  const data = {};
  if (!existing.description) data.description = movie.description;
  if (!existing.posterImageUrl) data.posterImageUrl = movie.poster;
  // 年齢区分は既定値（G）のままのときだけ取り込む
  if (existing.ageRating === 'G' && ageRating !== 'G') data.ageRating = ageRating;
  if (Object.keys(data).length > 0) await prisma.movie.update({ where: { id: existing.id }, data });

  const hasDirector = existing.creators.some((c) => c.role === 'DIRECTOR');
  const hasCast = existing.creators.some((c) => c.role === 'ACTOR');
  if (!hasDirector) await addCreators(existing.id, toNames(movie.director), 'DIRECTOR');
  if (!hasCast) await addCreators(existing.id, toNames(movie.cast), 'ACTOR');

  const filled = Object.keys(data).length > 0 || (!hasDirector && toNames(movie.director).length > 0) || (!hasCast && toNames(movie.cast).length > 0);
  return filled ? 'filled' : 'same';
}

/** すべての作品を取り込む */
async function main() {
  const counts = { added: 0, filled: 0, same: 0 };
  for (const movie of movies) counts[await syncMovie(movie)]++;
  console.log(`作品 ${movies.length} 件を確認しました（追加 ${counts.added} 件、空の項目を埋めた作品 ${counts.filled} 件）`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
