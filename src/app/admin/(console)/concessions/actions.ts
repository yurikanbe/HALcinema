'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';

export type ConcessionActionResult = { ok: true } | { ok: false; error: string };

/** 商品の id を bigint にする（数字でなければ null） */
function toId(id: string): bigint | null {
  return /^\d+$/.test(id) ? BigInt(id) : null;
}

/** 商品名を「A、B ほか n件」の形にまとめる */
function productNames(names: string[]): string {
  const shown = names.slice(0, 3).map((name) => `「${name}」`).join('、');
  return names.length > 3 ? `${shown} ほか${names.length - 3}件` : shown;
}

/** 館内フードを売り切れにする・販売を再開する（運営スタッフも可） */
export async function setSoldOut(productIds: string[], soldOut: boolean): Promise<ConcessionActionResult> {
  const actor = await requireAdminAction({ permission: 'concessions.manage' });
  const ids = productIds.map(toId).filter((id): id is bigint => id !== null);
  if (ids.length === 0 || ids.length !== productIds.length) return { ok: false, error: msg('E0006') };

  // 売り切れにした時刻は、すでに売り切れの商品では変えない
  const where = { id: { in: ids }, isActive: true, soldOutAt: soldOut ? null : { not: null } };
  const [targets] = await prisma.$transaction([
    prisma.concessionProduct.findMany({ where, select: { nameJa: true }, orderBy: { id: 'asc' } }),
    prisma.concessionProduct.updateMany({ where, data: { soldOutAt: soldOut ? new Date() : null } }),
  ]);
  if (targets.length > 0) {
    await recordAudit(actor, {
      action: soldOut ? 'CONCESSION_SOLD_OUT' : 'CONCESSION_RESTOCK',
      targetType: 'concession',
      summary: `${productNames(targets.map((t) => t.nameJa))}を${soldOut ? '売り切れに' : '販売再開'}`,
    });
  }
  revalidatePath(adminRoutes.concessions());
  return { ok: true };
}

/** 売り切れの商品をすべて販売再開する */
export async function restockAll(): Promise<ConcessionActionResult> {
  const actor = await requireAdminAction({ permission: 'concessions.manage' });
  const result = await prisma.concessionProduct.updateMany({
    where: { soldOutAt: { not: null } },
    data: { soldOutAt: null },
  });
  if (result.count > 0) {
    await recordAudit(actor, { action: 'CONCESSION_RESTOCK', targetType: 'concession', summary: `売り切れの商品 ${result.count}件をすべて販売再開` });
  }
  revalidatePath(adminRoutes.concessions());
  return { ok: true };
}
