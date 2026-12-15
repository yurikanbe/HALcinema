// 劇場ごとの座席の並び（/theaters の座席表に合わせる。Starry 200席・Abyss 120席・Cyber 70席）
const SEAT_LAYOUTS = {
  starry: { rows: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], seatsPerRow: 20 },
  abyss: { rows: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], seatsPerRow: 12 },
  cyber: { rows: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], seatsPerRow: 10 },
};

/** 劇場の座席数 */
function seatCountForTheater(theaterId) {
  const layout = SEAT_LAYOUTS[theaterId];
  return layout.rows.length * layout.seatsPerRow;
}

/** 座席の種類（前2列はプレミアム、最後の列の左端と右端は車椅子席） */
function seatFlags(layout, row, number) {
  return {
    isPremium: row === 'A' || row === 'B',
    isAccessible: row === layout.rows[layout.rows.length - 1] && (number === 1 || number === layout.seatsPerRow),
  };
}

module.exports = { SEAT_LAYOUTS, seatCountForTheater, seatFlags };
