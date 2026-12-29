import type { Metadata } from 'next';
import PageHeader from '@/components/admin/PageHeader';
import { prisma } from '@/lib/prisma';
import { DEFAULT_PRICES } from '@/lib/booking/pricing';
import { requireAdminPage } from '@/lib/admin/session';
import PricingForm from './PricingForm';

export const metadata: Metadata = { title: '料金設定' };

/** 21 料金設定（権限が必要）。price_settings（id = 1）の現在の値を表示する */
export default async function Page() {
  await requireAdminPage({ permission: 'pricing.manage' });
  // マイグレーションとシードで作成済み。なければ既定値で作る
  const include = { updatedBy: { select: { name: true } } } as const;
  const row =
    (await prisma.priceSetting.findUnique({ where: { id: 1 }, include })) ??
    (await prisma.priceSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {}, include }));

  return (
    <>
      <PageHeader title="料金設定" crumbs={[{ label: '料金設定' }]} />
      <PricingForm
        updatedAt={row.updatedAt.toISOString()}
        updatedBy={row.updatedBy?.name ?? null}
        defaults={DEFAULT_PRICES}
        initial={{
          starryBasePrice: String(row.starryBasePrice),
          abyssBasePrice: String(row.abyssBasePrice),
          cyberBasePrice: String(row.cyberBasePrice),
          seatMoveFee: String(row.seatMoveFee),
          seatMoveCashback: String(row.seatMoveCashback),
        }}
      />
    </>
  );
}
