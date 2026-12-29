// 管理画面のロール（運営スタッフの権限の組み合わせ）と、映画館の設備のサンプル

// ロールの権限のキーは src/lib/admin/permissions.ts と同じ
const STAFF_ROLES = [
  {
    name: '標準スタッフ',
    description: '映画・人物・上映スケジュール・お知らせ・館内フードの管理と、設備の点検の記録ができます。',
    permissions: ['movies.view', 'movies.edit', 'people.manage', 'schedules.view', 'schedules.edit', 'announcements.manage', 'siteNews.manage', 'concessions.manage', 'facilities.view', 'facilities.inspect'],
  },
  {
    name: '受付スタッフ',
    description: '上映スケジュールと会員の確認、売り切れの切り替え、設備の不具合の記録ができます。',
    permissions: ['movies.view', 'schedules.view', 'members.view', 'concessions.manage', 'facilities.view', 'facilities.inspect'],
  },
  {
    name: '設備担当',
    description: 'スクリーンと設備の管理ができます。',
    permissions: ['schedules.view', 'screens.manage', 'facilities.view', 'facilities.inspect', 'facilities.edit'],
  },
  {
    name: '劇場マネージャー',
    description: '料金設定とアカウントの管理以外のすべての操作ができます。',
    permissions: [
      'movies.view', 'movies.edit', 'people.manage', 'schedules.view', 'schedules.edit', 'screens.manage',
      'facilities.view', 'facilities.inspect', 'facilities.edit', 'members.view', 'members.suspend',
      'announcements.manage', 'siteNews.manage', 'sales.view', 'concessions.manage', 'auditLogs.view',
    ],
  },
];

/** ロールを登録する（同じ名前のロールがあれば変えない）。名前から ID を引ける Map を返す */
async function seedStaffRoles(prisma) {
  for (const role of STAFF_ROLES) {
    const found = await prisma.staffRole.findUnique({ where: { name: role.name }, select: { id: true } });
    if (!found) await prisma.staffRole.create({ data: role });
  }
  const rows = await prisma.staffRole.findMany({ select: { id: true, name: true } });
  return new Map(rows.map((r) => [r.name, r.id]));
}

/** 日本時間の今日から days 日ずらした日（@db.Date 用の UTC 0:00） */
function dbDate(days) {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days));
}

/** 次の点検日（前回の点検日 + 間隔） */
function nextOf(last, interval) {
  return last && interval ? new Date(last.getTime() + interval * 86400000) : null;
}

// スクリーンの種類ごとの設備（映写・音響・スクリーン・座席・空調・防災）
const SCREEN_EQUIPMENT = {
  Starry: [
    { name: '8K レーザー映写機（上方投影）', category: 'PROJECTOR', location: '映写室', modelNumber: 'LP-8K-DOME', interval: 90 },
    { name: 'Dolby Atmos 音響プロセッサー', category: 'SOUND', location: '映写室', modelNumber: 'AT-PRO-64', interval: 180 },
    { name: '全天周ドームスクリーン', category: 'SCREEN', location: '客席', modelNumber: 'DS-360', interval: 365 },
    { name: 'リクライニングシート', category: 'SEATING', location: '客席', modelNumber: 'RS-200', interval: 30 },
  ],
  Abyss: [
    { name: '4K レーザー映写機', category: 'PROJECTOR', location: '映写室', modelNumber: 'LP-4K-02', interval: 90 },
    { name: '没入型音響システム', category: 'SOUND', location: '映写室', modelNumber: 'IM-SND-12', interval: 180 },
    { name: 'シルバースクリーン', category: 'SCREEN', location: '客席', modelNumber: 'SS-120', interval: 365 },
    { name: '客席シート', category: 'SEATING', location: '客席', modelNumber: 'CS-120', interval: 60 },
  ],
  Cyber: [
    { name: 'LED スクリーン制御装置', category: 'PROJECTOR', location: '機械室', modelNumber: 'LED-CTRL-7', interval: 90 },
    { name: '立体音響システム', category: 'SOUND', location: '機械室', modelNumber: 'SP-3D-70', interval: 180 },
    { name: '高輝度 LED パネル', category: 'SCREEN', location: '客席', modelNumber: 'LED-P2.6', interval: 180 },
    { name: '客席シート', category: 'SEATING', location: '客席', modelNumber: 'CS-70', interval: 60 },
  ],
};

const COMMON_EQUIPMENT = [
  { name: 'スクリーン共通 空調', category: 'AIR_CONDITIONING', screenWide: true, location: '天井', interval: 90 },
  { name: '誘導灯・非常照明', category: 'SAFETY', screenWide: true, location: '客席出入口', interval: 180 },
  { name: 'ロビー空調', category: 'AIR_CONDITIONING', location: 'ロビー', interval: 90 },
  { name: '自動発券機 1号機', category: 'OTHER', location: 'ロビー', modelNumber: 'TK-100', interval: 30 },
  { name: '自動発券機 2号機', category: 'OTHER', location: 'ロビー', modelNumber: 'TK-100', interval: 30 },
  { name: 'ポップコーンマシン', category: 'CONCESSION', location: '売店厨房', modelNumber: 'PC-40', interval: 14 },
  { name: 'ドリンクサーバー', category: 'CONCESSION', location: '売店', modelNumber: 'DS-8', interval: 14 },
  { name: 'エレベーター', category: 'ACCESSIBILITY', location: 'ロビー奥', interval: 30 },
  { name: '多目的トイレ 呼び出し装置', category: 'ACCESSIBILITY', location: '1階 多目的トイレ', interval: 90 },
  { name: '自動火災報知設備', category: 'SAFETY', location: '館内全域', interval: 180 },
  { name: 'ロビー照明', category: 'LIGHTING', location: 'ロビー', interval: 180 },
];

// 状態が正常でない設備の例（名前と場所で選ぶ）と、その記録
const TROUBLES = [
  { match: (f) => f.name === '自動発券機 2号機', status: 'BROKEN', log: { kind: 'TROUBLE', days: -1, summary: 'レシート用紙の送りが止まる。メーカーへ修理を依頼済み。' } },
  { match: (f) => f.name === 'リクライニングシート' && f.screenNo === 2, status: 'MAINTENANCE', log: { kind: 'TROUBLE', days: -2, summary: 'E列12番のリクライニングが戻らない。部品の取り寄せ中。' } },
  { match: (f) => f.name === 'ポップコーンマシン', status: 'OPERATIONAL', overdue: true },
  { match: (f) => f.name === 'LED スクリーン制御装置' && f.screenNo === 7, status: 'OPERATIONAL', overdue: true },
];

/** 設備のサンプルを登録する（すでに設備があるときは何もしない。reset なら消してから入れる） */
async function seedFacilities(prisma, { reset = false } = {}) {
  if (reset) {
    await prisma.facilityMaintenanceLog.deleteMany();
    await prisma.facility.deleteMany();
  } else if ((await prisma.facility.count()) > 0) {
    return 0;
  }
  const screens = await prisma.screen.findMany({ orderBy: { screenNumber: 'asc' }, select: { id: true, screenNumber: true, conceptName: true } });
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true } });

  const items = [];
  for (const screen of screens) {
    const type = screen.conceptName.split(' ')[0];
    for (const e of SCREEN_EQUIPMENT[type] ?? []) items.push({ ...e, screenId: screen.id, screenNo: screen.screenNumber });
    for (const e of COMMON_EQUIPMENT.filter((c) => c.screenWide)) items.push({ ...e, screenId: screen.id, screenNo: screen.screenNumber });
  }
  for (const e of COMMON_EQUIPMENT.filter((c) => !c.screenWide)) items.push({ ...e, screenId: null, screenNo: null });

  let created = 0;
  for (const [index, item] of items.entries()) {
    const trouble = TROUBLES.find((t) => t.match(item));
    // 前回の点検日は間隔の中でばらつかせる。期限切れの例は間隔より前にする
    const lastDays = trouble?.overdue ? -(item.interval + 5) : -((index * 7) % item.interval) - 1;
    const lastInspectedOn = dbDate(lastDays);
    const facility = await prisma.facility.create({
      data: {
        name: item.name,
        category: item.category,
        screenId: item.screenId,
        location: item.location ?? null,
        modelNumber: item.modelNumber ?? null,
        status: trouble?.status ?? 'OPERATIONAL',
        installedOn: dbDate(-900 - (index % 5) * 30),
        inspectionIntervalDays: item.interval,
        lastInspectedOn,
        nextInspectionOn: nextOf(lastInspectedOn, item.interval),
      },
    });
    created += 1;
    if (!admin) continue;
    const logs = [{ kind: 'INSPECTION', performedOn: lastInspectedOn, statusAfter: 'OPERATIONAL', summary: '定期点検。異常なし。' }];
    if (trouble?.log) {
      logs.push({ kind: trouble.log.kind, performedOn: dbDate(trouble.log.days), statusAfter: trouble.status, summary: trouble.log.summary });
    }
    await prisma.facilityMaintenanceLog.createMany({
      data: logs.map((log) => ({ ...log, facilityId: facility.id, actorId: admin.id, actorName: admin.name })),
    });
  }
  return created;
}

module.exports = { STAFF_ROLES, seedStaffRoles, seedFacilities };
