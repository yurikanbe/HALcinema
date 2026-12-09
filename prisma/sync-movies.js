// movies.json の公開日・上映時間・上映シアターを DB に反映し、DB にない作品を追加する
const { PrismaClient } = require('@prisma/client');
const movies = require('../src/data/movies.json');

const prisma = new PrismaClient();

/** 監督名を1つの文字列にする */
function toDirectors(value) {
  if (!value) return '';
  return Array.isArray(value) ? value.join(', ') : value;
}

/** 作品を1件反映する。追加したら true */
async function syncMovie(movie) {
  const data = {
    titleJa: movie.title,
    durationMinutes: movie.duration,
    releaseDate: new Date(`${movie.releaseDate}T00:00:00.000Z`),
    theaterTypes: movie.theaters,
    isActive: true,
  };
  const existing = await prisma.movie.findUnique({ where: { slug: movie.id }, select: { id: true } });
  if (existing) {
    await prisma.movie.update({ where: { id: existing.id }, data });
    return false;
  }

  const director = toDirectors(movie.director);
  await prisma.movie.create({
    data: {
      ...data,
      slug: movie.id,
      genre: movie.category,
      genres: [movie.category],
      description: movie.description,
      posterImageUrl: movie.poster,
      normalPrice: 2000,
      secondMoviePrice: 1200,
      ...(director
        ? { creators: { create: [{ role: 'DIRECTOR', creator: { create: { name: director, role: 'DIRECTOR' } } }] } }
        : {}),
    },
  });
  return true;
}

/** すべての作品を反映する */
async function main() {
  let added = 0;
  for (const movie of movies) {
    if (await syncMovie(movie)) added++;
  }
  console.log(`作品 ${movies.length} 件を反映しました（うち追加 ${added} 件）`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
