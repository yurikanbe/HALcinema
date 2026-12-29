'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { PRICE_FIELDS, validatePrices, type PriceInput } from './validation';

export type PricingResult = { errors: FieldErrors } | { ok: true; updatedAt: string };

/** 料金設定を保存する（権限が必要。新しい予約の料金計算に使われる） */
export async function updatePriceSettings(rawInput: PriceInput): Promise<PricingResult> {
  const user = await requireAdminAction({ permission: 'pricing.manage' });
  const input = Object.fromEntries(PRICE_FIELDS.map(({ key }) => [key, String(rawInput?.[key] ?? '')])) as PriceInput;

  const errors = validatePrices(input);
  if (Object.keys(errors).length > 0) return { errors };

  const data = Object.fromEntries(PRICE_FIELDS.map(({ key }) => [key, Number(input[key].trim())])) as Record<keyof PriceInput, number>;
  try {
    const before = await prisma.priceSetting.findUnique({ where: { id: 1 } });
    const saved = await prisma.priceSetting.upsert({
      where: { id: 1 },
      create: { id: 1, ...data, updatedById: user.id },
      update: { ...data, updatedById: user.id },
      select: { updatedAt: true },
    });
    const changes = PRICE_FIELDS.filter(({ key }) => before?.[key] !== data[key]).map(
      ({ key, label }) => `${label} ${before ? `${before[key].toLocaleString()}円→` : ''}${data[key].toLocaleString()}円`,
    );
    if (changes.length > 0) await recordAudit(user, { action: 'PRICE_UPDATE', targetType: 'pricing', summary: changes.join('、') });
    revalidatePath(adminRoutes.pricing());
    return { ok: true, updatedAt: saved.updatedAt.toISOString() };
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
}
