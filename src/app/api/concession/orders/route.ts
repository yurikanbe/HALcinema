import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { asBigIntId } from '@/lib/api/bookingPayload';
import { jsonError, jsonOk, withInvalidId, userMessage } from '@/lib/api/response';
import { getSessionUser } from '@/lib/api/session';
import { isDevToolsEnabled } from '@/lib/dev/tools';
import { canOrderFood, FOOD_ORDER_AFTER_START_MINUTES } from '@/lib/concession/window';
import { buildOptionLabel, type OptionSelections } from '@/lib/concession/menu';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { sendConcessionOrderConfirmation } from '@/lib/concession/orderMail';

interface OrderItemInput {
  productId?: string | number;
  quantity?: number;
  /** 選んだ味やドリンク */
  options?: OptionSelections;
}

interface CreateOrderPayload {
  bookingId?: string | number;
  pickupCounterId?: string | number;
  items?: OrderItemInput[];
  /** 開発用：上映終了デモでは注文時間を問わない */
  simulateEnd?: boolean;
}

/** 受け取り番号を作る */
function createPickupCode(): string {
  return `F${Date.now().toString(36).toUpperCase().slice(-5)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

/** 館内フードを注文する */
export const POST = withInvalidId(async (request: Request) => {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return jsonError('館内注文にはログインが必要です', 401);
  }

  let payload: CreateOrderPayload;
  try {
    payload = await request.json();
  } catch {
    return jsonError('リクエストの形式が正しくありません', 400);
  }

  if (!payload.items?.length) {
    return jsonError('注文商品を1つ以上選択してください', 400);
  }
  if (payload.items.length > 30) {
    return jsonError('一度に注文できるのは30品目までです', 400);
  }

  let pickupCounterId: bigint;
  let bookingId: bigint;
  try {
    pickupCounterId = asBigIntId(payload.pickupCounterId, 'pickupCounterId');
    // 注文は予約（チケット）にひもづける
    bookingId = asBigIntId(payload.bookingId, 'bookingId');
  } catch (error) {
    return jsonError(userMessage(error, 'リクエストの形式が正しくありません'), 400);
  }

  const normalizedItems = payload.items.map((item) => ({
    productId: asBigIntId(item.productId, 'productId'),
    quantity: Number(item.quantity ?? 1),
    options: item.options,
  }));
  if (normalizedItems.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10)) {
    return jsonError('数量は1〜10の整数で指定してください', 400);
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      const counter = await tx.pickupCounter.findFirst({
        where: { id: pickupCounterId, isActive: true },
      });
      if (!counter) throw new Error('受取カウンターが見つかりません');

      const booking = await tx.booking.findFirst({
        where: { id: bookingId, userId: sessionUser.id, status: 'CONFIRMED' },
        select: { screening: { select: { startTime: true, endTime: true } } },
      });
      if (!booking) throw new Error('関連する予約が見つかりません');
      // 上映中盤は注文を受けない（上映前〜開始20分後と、上映終了後は受ける）
      const simulate = payload.simulateEnd === true && isDevToolsEnabled();
      if (!simulate && !canOrderFood(booking.screening.startTime, booking.screening.endTime)) {
        throw new Error(`上映中の注文は、上映開始${FOOD_ORDER_AFTER_START_MINUTES}分後までです。上映終了後に改めてご注文ください`);
      }

      const productIds = [...new Set(normalizedItems.map((item) => item.productId.toString()))].map(
        BigInt,
      );
      const products = await tx.concessionProduct.findMany({
        where: { id: { in: productIds }, isActive: true },
      });
      const productById = new Map(products.map((product) => [product.id.toString(), product]));
      if (productById.size !== productIds.length) {
        throw new Error('選択した商品の一部が利用できません');
      }
      const soldOutProduct = products.find((product) => product.soldOutAt);
      if (soldOutProduct) throw new Error(`申し訳ありません。「${soldOutProduct.nameJa}」は売り切れました`);
      // セットの中身（ドリンクなど）の売り切れも確かめる
      const soldOutSlugs = new Set(
        (await tx.concessionProduct.findMany({ where: { soldOutAt: { not: null } }, select: { slug: true } })).map(
          (row) => row.slug,
        ),
      );

      const lineItems = normalizedItems.map((item) => {
        const product = productById.get(item.productId.toString())!;
        return {
          productId: product.id,
          quantity: item.quantity,
          unitPrice: product.price,
          // 味やドリンクはメニューの選択肢にあるものだけ受ける
          optionLabel: buildOptionLabel(product.slug, item.options, soldOutSlugs),
        };
      });
      const totalAmount = lineItems.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      );

      return tx.concessionOrder.create({
        data: {
          userId: sessionUser.id,
          bookingId,
          pickupCounterId,
          pickupCode: createPickupCode(),
          status: 'PENDING',
          totalAmount,
          items: { create: lineItems },
        },
        include: {
          items: { include: { product: true } },
          pickupCounter: { include: { screen: true } },
        },
      });
    });

    // デモ: 数秒で調理完了扱いにする代わりに即 READY
    const readyOrder = await prisma.concessionOrder.update({
      where: { id: order.id },
      data: { status: 'READY', readyAt: new Date() },
      include: {
        items: { include: { product: true } },
        pickupCounter: { include: { screen: true } },
      },
    });

    // 注文完了メールは応答を返したあとに送る
    const baseUrl = await appBaseUrl();
    after(() => sendConcessionOrderConfirmation(readyOrder.id, baseUrl));

    return jsonOk(
      {
        order: {
          id: readyOrder.id.toString(),
          pickupCode: readyOrder.pickupCode,
          status: readyOrder.status,
          totalAmount: readyOrder.totalAmount,
          pickupCounter: {
            name: readyOrder.pickupCounter.name,
            locationLabel: readyOrder.pickupCounter.locationLabel,
            screenLabel: `${readyOrder.pickupCounter.screen.conceptName} Screen ${readyOrder.pickupCounter.screen.screenNumber}`,
          },
          items: readyOrder.items.map((item) => ({
            nameJa: item.product.nameJa,
            optionLabel: item.optionLabel,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(userMessage(error, '注文に失敗しました'), 400);
  }
});
