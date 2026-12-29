import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin/session';
import { MENU_CATEGORIES } from '@/lib/concession/menu';
import StockTable, { type StockGroup } from './StockTable';

export const metadata: Metadata = { title: '館内フード' };

/** 27 館内フード。売り切れの管理（運営スタッフも使う） */
export default async function Page() {
  await requireAdminPage({ permission: 'concessions.manage' });

  const products = await prisma.concessionProduct.findMany({
    where: { isActive: true },
    select: { id: true, slug: true, nameJa: true, price: true, soldOutAt: true },
    orderBy: { sortOrder: 'asc' },
  });
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  // メニューの分類・小見出しの順に並べる
  const groups: StockGroup[] = MENU_CATEGORIES.flatMap((category) =>
    category.groups.map((group) => ({
      category: category.name,
      name: group.name,
      items: group.items.flatMap((item) => {
        const p = bySlug.get(item.slug);
        return p
          ? [{ id: p.id.toString(), name: p.nameJa, price: p.price, soldOutAt: p.soldOutAt?.toISOString() ?? null }]
          : [];
      }),
    })),
  ).filter((g) => g.items.length > 0);

  return (
    <>
      <PageHeader title="館内フード" crumbs={[{ label: '館内フード' }]} />
      <p className="adm-muted" style={{ marginTop: -8, marginBottom: 16 }}>
        売り切れにした商品は、お客様の注文画面で選べなくなります。ドリンクやスイーツはセットの選択肢からも外れます。
      </p>
      <StockTable groups={groups} />
    </>
  );
}
