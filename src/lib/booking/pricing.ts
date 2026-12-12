import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { PREMIUM_SURCHARGE } from '@/lib/booking/reserveData';

import type { TheaterId } from '@/lib/site/theaterConfig';

// 劇場名から劇場 ID への対応
export const THEATER_ID_BY_NAME: Record<string, TheaterId> = {
  'Starry Theater': 'starry',
  'Abyss Theater': 'abyss',
  'Cyber Theater': 'cyber',
};

// 既定の料金（学校指定）。料金設定がまだないときと「既定値に戻す」で使う
export const DEFAULT_PRICES = {
  starryBasePrice: 1800,
  abyssBasePrice: 1800,
  cyberBasePrice: 1800,
  seatMoveFee: 100,
  seatMoveCashback: 100,
};

// 劇場の基本料金と比べる券種（ほかの券種はこの券種との差額を保つ）
const GENERAL_TICKET_NAME = '一般';

export type Prices = typeof DEFAULT_PRICES;

type Db = PrismaClient | Prisma.TransactionClient;

/** 管理画面の料金設定を読む */
export async function loadPrices(db: Db = prisma): Promise<Prices> {
  const row = await db.priceSetting.findUnique({
    where: { id: 1 },
    select: { starryBasePrice: true, abyssBasePrice: true, cyberBasePrice: true, seatMoveFee: true, seatMoveCashback: true },
  });
  return row ?? DEFAULT_PRICES;
}

/** 劇場の基本料金（3劇場以外は null） */
function theaterBasePrice(prices: Prices, theaterName: string | null | undefined): number | null {
  switch (THEATER_ID_BY_NAME[theaterName ?? '']) {
    case 'starry':
      return prices.starryBasePrice;
    case 'abyss':
      return prices.abyssBasePrice;
    case 'cyber':
      return prices.cyberBasePrice;
    default:
      return null;
  }
}

/** 券種ごとの料金を劇場の基本料金に合わせる関数を作る（一般との差額を保つ） */
export function ticketPricer(
  prices: Prices,
  ticketTypes: { nameJa: string; basePrice: number }[],
  theaterName: string | null | undefined,
): (ticketBasePrice: number) => number {
  const base = theaterBasePrice(prices, theaterName);
  const general =
    ticketTypes.find((ticket) => ticket.nameJa === GENERAL_TICKET_NAME)?.basePrice ??
    Math.max(0, ...ticketTypes.map((ticket) => ticket.basePrice));
  const diff = base === null ? 0 : base - general;
  return (ticketBasePrice) => Math.max(0, ticketBasePrice + diff);
}

/** 座席1席の料金（券種の料金にプレミアム席の追加料金を足す） */
export function seatPrice(ticketPrice: number, isPremium: boolean): number {
  return ticketPrice + (isPremium ? PREMIUM_SURCHARGE : 0);
}
