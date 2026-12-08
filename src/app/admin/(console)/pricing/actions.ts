'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import type { FieldErrors } from '@/lib/admin/validation';
import { FORM_ERROR } from '../movies/shared';
import { PRICE_FIELDS, validatePrices, type PriceInput } from './validation';

export type PricingResult = { errors: FieldErrors } | { ok: true; updatedAt: string };

/**
 * 料金設定の保存（運営管理者のみ）。price_settings（id = 1）を更新し、更新したユーザーを記録する。
 * 予約サイトの料金計算には反映しない（決定済み）。
 */
export async function updatePriceSettings(rawInput: PriceInput): Promise<PricingResult> {
  const user = await requireAdminAction({ adminOnly: true });
  const input = Object.fromEntries(PRICE_FIELDS.map(({ key }) => [key, String(rawInput?.[key] ?? '')])) as PriceInput;

  const errors = validatePrices(input);
  if (Object.keys(errors).length > 0) return { errors };

  const data = Object.fromEntries(PRICE_FIELDS.map(({ key }) => [key, Number(input[key].trim())])) as Record<keyof PriceInput, number>;
  try {
    const saved = await prisma.priceSetting.upsert({
      where: { id: 1 },
      create: { id: 1, ...data, updatedById: user.id },
      update: { ...data, updatedById: user.id },
      select: { updatedAt: true },
    });
    revalidatePath(adminRoutes.pricing());
    return { ok: true, updatedAt: saved.updatedAt.toISOString() };
  } catch {
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
}
