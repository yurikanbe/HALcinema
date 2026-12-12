import { prisma } from '@/lib/prisma';
import type { MenuProduct } from '@/components/after-movie/ConcessionMenu';

// 注文画面に渡す受け取りカウンター
export interface PickupCounterView {
  id: string;
  name: string;
  locationLabel: string;
  screenLabel: string;
}

/** 販売中の館内フード（売り切れの印つき）を読む */
export async function loadConcessionProducts(): Promise<MenuProduct[]> {
  const products = await prisma.concessionProduct.findMany({
    where: { isActive: true },
    select: { id: true, slug: true, price: true, soldOutAt: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return products.map((p) => ({ id: p.id.toString(), slug: p.slug, price: p.price, soldOut: p.soldOutAt != null }));
}

/** 受け取りカウンターを読む（スクリーンの指定があればその入口のものだけ） */
export async function loadPickupCounters(screenId?: bigint): Promise<PickupCounterView[]> {
  const counters = await prisma.pickupCounter.findMany({
    where: { isActive: true, ...(screenId ? { screenId } : {}) },
    select: {
      id: true,
      name: true,
      locationLabel: true,
      screen: { select: { conceptName: true, screenNumber: true } },
    },
    orderBy: [{ screenId: 'asc' }, { sortOrder: 'asc' }],
  });
  return counters.map((c) => ({
    id: c.id.toString(),
    name: c.name,
    locationLabel: c.locationLabel,
    screenLabel: `${c.screen.conceptName} / Screen ${c.screen.screenNumber}`,
  }));
}
