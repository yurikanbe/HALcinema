// news.json のお知らせを DB に取り込む。同じタイトルのお知らせがあれば取り込まない（管理画面での変更は上書きしない）
const { PrismaClient } = require('@prisma/client');
const news = require('../src/data/news.json');

const prisma = new PrismaClient();

// news.json の種類と DB の値
const CATEGORY = { campaign: 'CAMPAIGN', event: 'EVENT', info: 'ANNOUNCEMENT' };

/** お知らせを1件取り込む。追加したら true */
async function syncNews(item) {
  const exists = await prisma.news.findFirst({ where: { title: item.title }, select: { id: true } });
  if (exists) return false;
  await prisma.news.create({
    data: {
      title: item.title,
      category: CATEGORY[item.category] ?? 'ANNOUNCEMENT',
      body: item.body,
      isFeatured: !!item.featured,
      publishedAt: new Date(`${item.date}T00:00:00+09:00`),
    },
  });
  return true;
}

/** すべてのお知らせを取り込む */
async function main() {
  let added = 0;
  // 古い順に入れて、ID も公開順に並ぶようにする
  for (const item of [...news].sort((a, b) => a.date.localeCompare(b.date))) {
    if (await syncNews(item)) added++;
  }
  // バナー表示は1件だけにする（新しいものを残す）
  const featured = await prisma.news.findMany({ where: { isFeatured: true }, orderBy: { publishedAt: 'desc' }, select: { id: true } });
  if (featured.length > 1) {
    await prisma.news.updateMany({ where: { id: { in: featured.slice(1).map((f) => f.id) } }, data: { isFeatured: false } });
  }
  console.log(`お知らせ ${news.length} 件を確認しました（追加 ${added} 件）`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
