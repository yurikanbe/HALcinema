// 実際の映画館のような予約のサンプルを入れる（上映回ごとに座席を埋め、館内フードの注文も付ける）
// 入れたものは目印（予約番号 SMP-、会員のメール @sample.halcinema.test）で見分け、入れ直すときは先に消す
// npm run db:sample-bookings          入れ直す
// npm run db:sample-bookings -- --reset  消すだけ
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const SAMPLE_DOMAIN = 'sample.halcinema.test';
const BOOKING_PREFIX = 'SMP-';
const MEMBER_COUNT = 80;
const DAY = 24 * 60 * 60 * 1000;
const PREMIUM_SURCHARGE = 500;

// 家族向けの作品（子どもの券種を多めにする）
const FAMILY_TITLES = /ちいかわ|クレヨンしんちゃん|ドラえもん|トイ・ストーリー|マリオ|コナン/;

const SURNAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水', '山崎', '森', '池田', '橋本', '阿部', '石川', '前田', '藤田', '後藤', '岡田'];
const GIVEN_NAMES = ['陽翔', '蓮', '湊', '大翔', '悠真', '結衣', '陽葵', '美咲', 'さくら', '葵', '翔太', '健太', '大輔', '直樹', '拓也', '彩花', '真由', '優花', '千尋', '奈々', '亮', '誠', '恵', '舞', '綾香', '遥', '颯', '凛', '杏', '花子'];

/** 毎回同じ並びになる乱数を作る */
function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = createRandom(20261215);

/** 範囲の整数を1つ選ぶ */
function randInt(min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** 配列から1つ選ぶ */
function pick(list) {
  return list[Math.floor(random() * list.length)];
}

/** 重み付きで1つ選ぶ（[値, 重み] の並び） */
function weighted(pairs) {
  const total = pairs.reduce((sum, [, w]) => sum + w, 0);
  let r = random() * total;
  for (const [value, w] of pairs) {
    r -= w;
    if (r <= 0) return value;
  }
  return pairs[pairs.length - 1][0];
}

/** 英数字の目印を作る */
function code(length) {
  let s = '';
  while (s.length < length) s += Math.floor(random() * 36).toString(36);
  return s.slice(0, length).toUpperCase();
}

/** 日本時間の時と曜日 */
function jst(date) {
  const d = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return { hour: d.getUTCHours(), weekday: d.getUTCDay() };
}

/** 配列を区切って順に処理する */
async function inChunks(list, size, fn) {
  for (let i = 0; i < list.length; i += size) await fn(list.slice(i, i + size));
}

/** 前に入れたサンプルを消す */
async function resetSamples() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: `@${SAMPLE_DOMAIN}` } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const orders = await prisma.concessionOrder.deleteMany({ where: { userId: { in: userIds } } });
  const bookings = await prisma.booking.findMany({ where: { bookingNumber: { startsWith: BOOKING_PREFIX } }, select: { id: true } });
  await inChunks(bookings.map((b) => b.id), 2000, async (ids) => {
    await prisma.screeningSeatLock.deleteMany({ where: { bookingId: { in: ids } } });
    await prisma.booking.deleteMany({ where: { id: { in: ids } } });
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  console.log(`前のサンプルを消しました（予約 ${bookings.length} 件、会員 ${userIds.length} 人、フード注文 ${orders.count} 件）`);
}

/** サンプルの会員を作る */
async function createMembers(now) {
  const data = Array.from({ length: MEMBER_COUNT }, (_, i) => {
    const n = String(i + 1).padStart(3, '0');
    // 最近の登録ほど多い
    const daysAgo = Math.floor(120 * random() ** 1.6);
    return {
      memberId: `SMP${n}`,
      email: `member${n}@${SAMPLE_DOMAIN}`,
      name: `${pick(SURNAMES)} ${pick(GIVEN_NAMES)}`,
      role: 'MEMBER',
      createdAt: new Date(now.getTime() - daysAgo * DAY - randInt(0, 86_000) * 1000),
    };
  });
  await prisma.user.createMany({ data });
  return prisma.user.findMany({ where: { email: { endsWith: `@${SAMPLE_DOMAIN}` } }, select: { id: true, createdAt: true } });
}

/** 上映回が最終的にどれくらい埋まるか（0〜1） */
function finalOccupancy(screening, theater) {
  const release = screening.movie.releaseDate ?? screening.startTime;
  const daysSinceRelease = (screening.startTime - release) / DAY;
  const movie = daysSinceRelease < 8 ? 1.0 : daysSinceRelease < 22 ? 0.8 : daysSinceRelease < 60 ? 0.55 : 0.38;
  const { hour, weekday } = jst(screening.startTime);
  const time = hour < 12 ? 0.55 : hour < 15 ? 0.75 : hour < 18 ? 0.85 : hour < 21 ? 1.0 : 0.6;
  const day = weekday === 0 || weekday === 6 ? 1.3 : weekday === 5 ? 1.1 : 0.85;
  const size = { starry: 0.8, abyss: 0.9, cyber: 1.0 }[theater] ?? 0.9;
  const value = 1.05 * movie * time * day * size * (0.8 + random() * 0.4);
  return Math.min(1, Math.max(0.03, value));
}

/** まだ先の回は、売れている割合を下げる（公開直後の作品は前売りが早く売れる） */
function soldShare(screening, now) {
  const daysAhead = (screening.startTime - now) / DAY;
  if (daysAhead <= 0) return 1;
  const share = Math.max(0.12, 1 - 0.85 * Math.min(daysAhead / 9, 1) ** 0.6);
  const release = screening.movie.releaseDate ?? screening.startTime;
  return (screening.startTime - release) / DAY < 8 ? Math.sqrt(share) : share;
}

/** 席の座りやすさ（中央やや後ろが高い） */
function seatScore(seat, rows, perRow) {
  const depth = rows.indexOf(seat.rowLabel) / Math.max(1, rows.length - 1);
  const center = Math.abs(seat.seatNumber - (perRow + 1) / 2) / perRow;
  return 1 - Math.abs(depth - 0.65) * 0.9 - center * 1.2 + random() * 0.35;
}

/** 連れの人数ぶん、並んだ空席を選ぶ */
function pickSeats(size, free, layout) {
  const rowsByScore = [...layout.rows].sort(() => random() - 0.5);
  let best = null;
  for (const row of rowsByScore) {
    const seats = layout.byRow.get(row).filter((s) => free.has(s.id.toString()));
    for (let i = 0; i + size <= seats.length; i += 1) {
      const block = seats.slice(i, i + size);
      if (block[size - 1].seatNumber - block[0].seatNumber !== size - 1) continue;
      const score = block.reduce((sum, s) => sum + layout.score.get(s.id.toString()), 0) / size;
      if (!best || score > best.score) best = { seats: block, score };
    }
  }
  if (best) return best.seats;
  // 並びがなければ、ばらばらに座る
  const rest = [...free].map((id) => layout.seatById.get(id)).sort((a, b) => layout.score.get(b.id.toString()) - layout.score.get(a.id.toString()));
  return rest.slice(0, size);
}

/** 作品に合わせて券種を選ぶ */
function pickTicket(ticketTypes, family) {
  const byName = (name) => ticketTypes.find((t) => t.nameJa === name) ?? ticketTypes[0];
  return weighted(
    family
      ? [[byName('一般'), 45], [byName('大学生等'), 8], [byName('中学・高校生'), 12], [byName('小学生・幼児'), 35]]
      : [[byName('一般'), 64], [byName('大学生等'), 18], [byName('中学・高校生'), 12], [byName('小学生・幼児'), 6]],
  );
}

/** 予約した日時（上映の前、今より前） */
function bookedAt(startTime, now) {
  const hoursBefore = weighted([[[0.3, 6], 35], [[6, 48], 40], [[48, 240], 25]]);
  const before = (hoursBefore[0] + random() * (hoursBefore[1] - hoursBefore[0])) * 60 * 60 * 1000;
  const at = new Date(startTime.getTime() - before);
  return at < now ? at : new Date(now.getTime() - random() * 36 * 60 * 60 * 1000);
}

/** すべての上映回に予約を入れる */
async function main() {
  await resetSamples();
  if (process.argv.includes('--reset')) return;

  const now = new Date();
  const [members, ticketTypes, prices, screens, products, counters, screenings, takenLocks] = await Promise.all([
    createMembers(now),
    prisma.ticketType.findMany({ where: { isActive: true } }),
    prisma.priceSetting.findUnique({ where: { id: 1 } }),
    prisma.screen.findMany({ select: { id: true, conceptName: true, seats: { select: { id: true, rowLabel: true, seatNumber: true, isPremium: true, isAccessible: true } } } }),
    prisma.concessionProduct.findMany({ where: { isActive: true }, select: { id: true, category: true, price: true } }),
    prisma.pickupCounter.findMany({ where: { isActive: true }, select: { id: true, screenId: true } }),
    prisma.screening.findMany({
      where: { status: 'SCHEDULED' },
      select: { id: true, screenId: true, startTime: true, endTime: true, movie: { select: { titleJa: true, releaseDate: true } } },
      orderBy: { startTime: 'asc' },
    }),
    prisma.screeningSeatLock.findMany({ select: { screeningId: true, seatId: true } }),
  ]);

  const general = ticketTypes.find((t) => t.nameJa === '一般') ?? ticketTypes[0];
  const basePrice = { starry: prices?.starryBasePrice ?? 1800, abyss: prices?.abyssBasePrice ?? 1800, cyber: prices?.cyberBasePrice ?? 1800 };
  const taken = new Set(takenLocks.map((l) => `${l.screeningId}:${l.seatId}`));

  // スクリーンごとの席の並び
  const layouts = new Map(
    screens.map((screen) => {
      const rows = [...new Set(screen.seats.map((s) => s.rowLabel))].sort();
      const perRow = Math.max(...screen.seats.map((s) => s.seatNumber));
      const byRow = new Map(rows.map((r) => [r, screen.seats.filter((s) => s.rowLabel === r).sort((a, b) => a.seatNumber - b.seatNumber)]));
      const score = new Map(screen.seats.map((s) => [s.id.toString(), seatScore(s, rows, perRow)]));
      const seatById = new Map(screen.seats.map((s) => [s.id.toString(), s]));
      const theater = screen.conceptName.split(' ')[0].toLowerCase();
      return [screen.id.toString(), { rows, byRow, score, seatById, theater, seats: screen.seats }];
    }),
  );

  const drinks = products.filter((p) => p.category === 'ドリンク');
  const foods = products.filter((p) => p.category !== 'ドリンク');

  const bookings = [];
  const seatRows = [];
  const orders = [];
  let seq = 0;

  for (const screening of screenings) {
    const layout = layouts.get(screening.screenId.toString());
    if (!layout) continue;
    const family = FAMILY_TITLES.test(screening.movie.titleJa);
    const target = Math.round(layout.seats.length * finalOccupancy(screening, layout.theater) * soldShare(screening, now));
    // 車椅子席は、ほとんど空けておく
    const free = new Set(
      layout.seats
        .filter((s) => !taken.has(`${screening.id}:${s.id}`) && (!s.isAccessible || random() < 0.05))
        .map((s) => s.id.toString()),
    );
    let filled = 0;
    while (filled < target && free.size > 0) {
      const size = Math.min(weighted([[1, 30], [2, 45], [3, 12], [4, 10], [5, 2], [6, 1]]), target - filled || 1, free.size);
      const seats = pickSeats(size, free, layout);
      if (seats.length === 0) break;
      seats.forEach((s) => free.delete(s.id.toString()));
      filled += seats.length;

      const createdAt = bookedAt(screening.startTime, now);
      const member = random() < 0.7 ? pick(members.filter((m) => m.createdAt < createdAt)) : null;
      const number = `${BOOKING_PREFIX}${String(++seq).padStart(6, '0')}-${code(4)}`;
      const lines = seats.map((seat) => {
        const ticket = pickTicket(ticketTypes, family);
        const unitPrice = basePrice[layout.theater] + (ticket.basePrice - general.basePrice) + (seat.isPremium ? PREMIUM_SURCHARGE : 0);
        return { screeningId: screening.id, seatId: seat.id, ticketTypeId: ticket.id, unitPrice };
      });
      const total = lines.reduce((sum, l) => sum + l.unitPrice, 0);
      const ended = screening.endTime < now;
      const started = screening.startTime < now;
      bookings.push({
        data: {
          userId: member?.id ?? null,
          screeningId: screening.id,
          bookingNumber: number,
          bookingType: member ? 'MEMBER' : 'GUEST',
          guestName: member ? null : `${pick(SURNAMES)} ${pick(GIVEN_NAMES)}`,
          guestEmail: member ? null : `guest${seq}@${SAMPLE_DOMAIN}`,
          totalAmount: total,
          paymentMethod: random() < 0.75 ? 'CREDIT_CARD' : 'QR',
          paymentStatus: 'COMPLETED',
          status: 'CONFIRMED',
          checkedInAt: started && random() < 0.95 ? new Date(screening.startTime.getTime() - randInt(3, 25) * 60 * 1000) : null,
          // 通知やメールの定期処理の対象にしない
          reminderNotifiedAt: createdAt,
          reminderMailedAt: createdAt,
          afterMovieNotifiedAt: ended ? screening.endTime : null,
          createdAt,
        },
        lines,
      });
      seatRows.push(...lines.map((l) => ({ ...l, bookingNumber: number, userId: member?.id ?? null })));

      // 会員の3割ほどは、上映前にフードを注文する
      if (member && random() < 0.3 && drinks.length > 0) {
        const items = [];
        const people = Math.min(seats.length, 3);
        for (let i = 0; i < people; i += 1) items.push({ productId: pick(drinks).id });
        if (foods.length > 0 && random() < 0.8) items.push({ productId: pick(foods).id });
        const merged = new Map();
        for (const it of items) {
          const key = it.productId.toString();
          const prev = merged.get(key) ?? { productId: it.productId, quantity: 0, unitPrice: products.find((p) => p.id === it.productId).price };
          prev.quantity += 1;
          merged.set(key, prev);
        }
        const counterList = counters.filter((c) => c.screenId === screening.screenId);
        if (counterList.length > 0) {
          const orderedAt = new Date(Math.min(now.getTime(), createdAt.getTime() + randInt(1, 30) * 60 * 1000));
          orders.push({
            data: {
              userId: member.id,
              pickupCounterId: pick(counterList).id,
              pickupCode: `S${code(11)}`,
              status: started ? 'PICKED_UP' : 'PENDING',
              totalAmount: [...merged.values()].reduce((sum, it) => sum + it.unitPrice * it.quantity, 0),
              createdAt: orderedAt,
              readyAt: started ? new Date(screening.startTime.getTime() - 20 * 60 * 1000) : null,
              pickedUpAt: started ? new Date(screening.startTime.getTime() - randInt(5, 15) * 60 * 1000) : null,
            },
            bookingNumber: number,
            items: [...merged.values()],
          });
        }
      }
    }
  }

  // 計算のあいだに接続が切れることがあるので、つなぎ直してから書き込む
  await prisma.$disconnect();
  await prisma.$connect();

  // 予約を入れて、予約番号から ID を引けるようにする
  const idByNumber = new Map();
  await inChunks(bookings, 500, async (chunk) => {
    const created = await prisma.booking.createManyAndReturn({ data: chunk.map((b) => b.data), select: { id: true, bookingNumber: true } });
    created.forEach((b) => idByNumber.set(b.bookingNumber, b.id));
  });
  await inChunks(seatRows, 2000, async (chunk) => {
    const withId = chunk.map(({ bookingNumber, userId, ...l }) => ({ ...l, bookingId: idByNumber.get(bookingNumber), userId }));
    await prisma.bookingSeat.createMany({ data: withId.map((l) => ({ bookingId: l.bookingId, screeningId: l.screeningId, seatId: l.seatId, ticketTypeId: l.ticketTypeId, unitPrice: l.unitPrice })) });
    await prisma.screeningSeatLock.createMany({
      data: withId.map((l) => ({ screeningId: l.screeningId, seatId: l.seatId, userId: l.userId, bookingId: l.bookingId, status: 'CONFIRMED', expiresAt: null })),
    });
  });
  await inChunks(bookings, 2000, (chunk) =>
    prisma.payment.createMany({
      data: chunk.map((b) => ({
        bookingId: idByNumber.get(b.data.bookingNumber),
        provider: 'sample',
        method: b.data.paymentMethod,
        amount: b.data.totalAmount,
        status: 'COMPLETED',
        paidAt: b.data.createdAt,
        createdAt: b.data.createdAt,
      })),
    }),
  );
  await inChunks(orders, 500, async (chunk) => {
    const created = await prisma.concessionOrder.createManyAndReturn({
      data: chunk.map((o) => ({ ...o.data, bookingId: idByNumber.get(o.bookingNumber) })),
      select: { id: true, pickupCode: true },
    });
    const idByCode = new Map(created.map((o) => [o.pickupCode, o.id]));
    await prisma.concessionOrderItem.createMany({
      data: chunk.flatMap((o) => o.items.map((it) => ({ orderId: idByCode.get(o.data.pickupCode), productId: it.productId, quantity: it.quantity, unitPrice: it.unitPrice }))),
    });
  });

  const totalSeats = screenings.reduce((sum, s) => sum + (layouts.get(s.screenId.toString())?.seats.length ?? 0), 0);
  console.log(`会員 ${members.length} 人、予約 ${bookings.length} 件（${seatRows.length} 席）、フード注文 ${orders.length} 件を入れました`);
  console.log(`上映回 ${screenings.length} 回、全体の埋まり ${Math.round((seatRows.length / Math.max(1, totalSeats)) * 100)}%`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
