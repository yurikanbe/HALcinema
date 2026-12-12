// 館内フードのメニュー（src/data/concessionMenu.json）を DB の商品にそろえる
// 使い方: node prisma/sync-concession-menu.js
// 既存の注文は消さない。メニューから外れた商品は販売停止にするだけ
const { PrismaClient } = require('@prisma/client');
const concessionMenu = require('../src/data/concessionMenu.json');

const prisma = new PrismaClient();

/** メニューを商品の行にする */
function productRows() {
  let sortOrder = 0;
  return concessionMenu.categories.flatMap((category) =>
    category.groups.flatMap((group) =>
      group.items.map((item) => ({
        slug: item.slug,
        nameJa: item.name,
        category: category.name,
        price: item.price,
        sortOrder: (sortOrder += 1),
      })),
    ),
  );
}

/** 商品を登録・更新し、メニューにない商品を販売停止にする */
async function main() {
  const rows = productRows();
  for (const row of rows) {
    await prisma.concessionProduct.upsert({
      where: { slug: row.slug },
      update: { ...row, isActive: true },
      create: row,
    });
  }
  const stopped = await prisma.concessionProduct.updateMany({
    where: { slug: { notIn: rows.map((row) => row.slug) }, isActive: true },
    data: { isActive: false },
  });
  console.log(`メニュー ${rows.length} 件を反映、${stopped.count} 件を販売停止にしました`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
