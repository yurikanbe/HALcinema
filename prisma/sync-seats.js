// スクリーンの座席を seatLayouts.js の並びにそろえる。足りない席を足し、座席数と席の種類を直す（予約は消さない）
const { PrismaClient } = require('@prisma/client');
const { SEAT_LAYOUTS, seatCountForTheater, seatFlags } = require('./seatLayouts');

const prisma = new PrismaClient();

/** スクリーン名（Starry 1 など）から劇場を決める */
function theaterOf(conceptName) {
  const key = conceptName.split(' ')[0].toLowerCase();
  return SEAT_LAYOUTS[key] ? key : null;
}

/** 1スクリーンの座席をそろえる */
async function syncScreen(screen) {
  const theaterId = theaterOf(screen.conceptName);
  if (!theaterId) return null;
  const layout = SEAT_LAYOUTS[theaterId];
  const existing = await prisma.seat.findMany({ where: { screenId: screen.id }, select: { id: true, rowLabel: true, seatNumber: true } });
  const have = new Set(existing.map((s) => `${s.rowLabel}-${s.seatNumber}`));

  const missing = [];
  for (const row of layout.rows) {
    for (let number = 1; number <= layout.seatsPerRow; number += 1) {
      if (!have.has(`${row}-${number}`)) missing.push({ screenId: screen.id, rowLabel: row, seatNumber: number, ...seatFlags(layout, row, number) });
    }
  }
  // 並びの外にある席（予約に使われていることがあるので消さない）
  const outside = existing.filter((s) => !layout.rows.includes(s.rowLabel) || s.seatNumber > layout.seatsPerRow).length;

  await prisma.$transaction(async (tx) => {
    if (missing.length > 0) await tx.seat.createMany({ data: missing });
    // 席の種類は、並びが変わると最後の列も変わるので付け直す
    const last = layout.rows[layout.rows.length - 1];
    await tx.seat.updateMany({ where: { screenId: screen.id }, data: { isPremium: false, isAccessible: false } });
    await tx.seat.updateMany({ where: { screenId: screen.id, rowLabel: { in: ['A', 'B'] } }, data: { isPremium: true } });
    await tx.seat.updateMany({ where: { screenId: screen.id, rowLabel: last, seatNumber: { in: [1, layout.seatsPerRow] } }, data: { isAccessible: true } });
    await tx.screen.update({ where: { id: screen.id }, data: { seatCount: seatCountForTheater(theaterId) } });
  });
  return { name: screen.conceptName, added: missing.length, outside };
}

/** すべてのスクリーンをそろえる */
async function main() {
  const screens = await prisma.screen.findMany({ select: { id: true, conceptName: true }, orderBy: { screenNumber: 'asc' } });
  for (const screen of screens) {
    const result = await syncScreen(screen);
    if (!result) {
      console.log(`${screen.conceptName}: 劇場が分からないので飛ばしました`);
      continue;
    }
    console.log(`${result.name}: ${result.added} 席を追加${result.outside > 0 ? `（並びの外の席 ${result.outside} 席は残しています）` : ''}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
