'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';

export type ConcessionActionResult = { ok: true } | { ok: false; error: string };

/** 商品の id を bigint にする（数字でなければ null） */
function toId(id: string): bigint | null {
  return /^\d+$/.test(id) ? BigInt(id) : null;
}

/** 館内フードを売り切れにする・販売を再開する（運営スタッフも可） */
export async function setSoldOut(productIds: string[], soldOut: boolean): Promise<ConcessionActionResult> {
  await requireAdminAction();
  const ids = productIds.map(toId).filter((id): id is bigint => id !== null);
  if (ids.length === 0 || ids.length !== productIds.length) return { ok: false, error: msg('E0006') };

  await prisma.concessionProduct.updateMany({
    // 売り切れにした時刻は、すでに売り切れの商品では変えない
    where: { id: { in: ids }, isActive: true, ...(soldOut ? { soldOutAt: null } : {}) },
    data: { soldOutAt: soldOut ? new Date() : null },
  });
  revalidatePath(adminRoutes.concessions());
  return { ok: true };
}

/** 売り切れの商品をすべて販売再開する */
export async function restockAll(): Promise<ConcessionActionResult> {
  await requireAdminAction();
  await prisma.concessionProduct.updateMany({
    where: { soldOutAt: { not: null } },
    data: { soldOutAt: null },
  });
  revalidatePath(adminRoutes.concessions());
  return { ok: true };
}
