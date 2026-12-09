const { PrismaClient } = require('@prisma/client');

const movies = require('../src/data/movies.json');
const theaters = require('../src/data/theaters.json');
const schedules = require('../src/data/schedules.json');

const prisma = new PrismaClient();

const TICKET_TYPES = [
  { nameJa: '一般', basePrice: 1800 },
  { nameJa: '大学生等', basePrice: 1600 },
  { nameJa: '中学・高校生', basePrice: 1400 },
  { nameJa: '小学生・幼児', basePrice: 1000 },
];

const SEAT_LAYOUTS = {
  starry: { rows: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], seatsPerRow: 10 },
  abyss: { rows: ['A', 'B', 'C', 'D', 'E', 'F'], seatsPerRow: 10 },
  cyber: { rows: ['A', 'B', 'C', 'D', 'E'], seatsPerRow: 8 },
};

const THEATER_CONCEPT_NAMES = {
  starry: 'Starry',
  abyss: 'Abyss',
  cyber: 'Cyber',
};

/** 日付を YYYY-MM-DD にする */
function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD の日付に日数を足す */
function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

const BASE_SCREENING_DATE = toIsoDate(new Date());
const SCREENING_DAY_OFFSETS = [0, 1, 2, 3];

// 人物のふりがな（映画情報管理システムの人物一覧の並び順に使う）。
// デモ用の読み。正しい読みは管理画面の「人物編集」で直せる。
const DIRECTOR_KANA = {
  蓮井隆弘: 'はすいたかひろ',
  矢嶋哲生: 'やじまてつお',
  'ジョン・M・チュウ': 'じょん・えむ・ちゅう',
  'アーロン・ホーヴァス, マイケル・ジェレニック': 'あーろん・ほーゔぁす　まいける・じぇれにっく',
  福田雄一: 'ふくだゆういち',
  川村泰祐: 'かわむらたいすけ',
  'デヴィッド・フランケル': 'でゔぃっど・ふらんける',
  中江功: 'なかえいさお',
  'フィル・ロード, クリストファー・ミラー': 'ふぃる・ろーど　くりすとふぁー・みらー',
  松田圭太: 'まつだけいた',
  及川啓: 'おいかわけい',
  'アンドリュー・スタントン': 'あんどりゅー・すたんとん',
  'ジョン・ファヴロー': 'じょん・ふぁゔろー',
  佐藤信介: 'さとうしんすけ',
  渡辺正樹: 'わたなべまさき',
  松木彩: 'まつきあや',
  本広克行: 'もとひろかつゆき',
  長沼範裕: 'ながぬまのりひろ',
  黒沢清: 'くろさわきよし',
  'アントワーン・フークア': 'あんとわーん・ふーくあ',
  瀧悠輔: 'たきゆうすけ',
  是枝裕和: 'これえだひろかず',
};

/** 監督名を1つの文字列にする */
function toDirectors(value) {
  if (!value) return '';
  return Array.isArray(value) ? value.join(', ') : value;
}

/** 公開日（YYYY-MM-DD）を日付にする */
function toReleaseDate(isoDate) {
  if (!isoDate) return null;
  return new Date(`${isoDate}T00:00:00.000Z`);
}

/** 上映形式の表記を列挙値にする */
function toScreeningFormat(format) {
  if (format.includes('吹替')) return 'DUBBED';
  if (format.includes('字幕')) return 'SUBTITLED';
  return 'ORIGINAL';
}

/** 日本時間の日付と時刻を Date にする */
function toDateTime(date, time) {
  return new Date(`${date}T${time}:00+09:00`);
}

/** 日時に分を足す */
function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

/** 「Screen 3」からスクリーン番号を取り出す */
function parseScreenLabel(screen) {
  const match = screen.match(/(\d+)/);
  return match ? Number(match[1]) : 1;
}

/** 劇場の座席数 */
function seatCountForTheater(theaterId) {
  const layout = SEAT_LAYOUTS[theaterId];
  return layout.rows.length * layout.seatsPerRow;
}

/** 予約関連のデータを消す */
async function clearReservationData() {
  await prisma.$transaction([
    prisma.userNotification.deleteMany(),
    prisma.memberAnnouncement.deleteMany(),
    prisma.concessionOrderItem.deleteMany(),
    prisma.concessionOrder.deleteMany(),
    prisma.pickupCounter.deleteMany(),
    prisma.concessionProduct.deleteMany(),
    prisma.screenTransferTime.deleteMany(),
    prisma.seatMoveRequest.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.screeningSeatLock.deleteMany(),
    prisma.bookingSeat.deleteMany(),
    prisma.booking.deleteMany(),
    prisma.screening.deleteMany(),
    prisma.seat.deleteMany(),
    prisma.ticketType.deleteMany(),
    prisma.movieCreator.deleteMany(),
    prisma.userFavorite.deleteMany(),
    prisma.creator.deleteMany(),
    prisma.movie.deleteMany(),
    prisma.screen.deleteMany(),
    prisma.theater.deleteMany(),
  ]);
}

/** 券種を登録する */
async function seedTicketTypes() {
  await prisma.ticketType.createMany({
    data: TICKET_TYPES.map((ticketType) => ({
      nameJa: ticketType.nameJa,
      basePrice: ticketType.basePrice,
      isActive: true,
    })),
  });
}

/** 映画を登録する */
async function seedMovies() {
  const movieIdBySlug = new Map();

  for (const movie of movies) {
    const created = await prisma.movie.create({
      data: {
        slug: movie.id,
        titleJa: movie.title,
        titleEn: null,
        genre: movie.category,
        durationMinutes: movie.duration,
        description: movie.description,
        posterImageUrl: movie.poster,
        isActive: true,
        releaseDate: toReleaseDate(movie.releaseDate),
        theaterTypes: movie.theaters,
        normalPrice: 2000,
        secondMoviePrice: 1200,
      },
    });

    movieIdBySlug.set(movie.id, created.id);

    const directors = toDirectors(movie.director);
    if (directors) {
      const creator = await prisma.creator.create({
        data: {
          name: directors,
          nameKana: DIRECTOR_KANA[directors] ?? null,
          role: 'DIRECTOR',
        },
      });

      await prisma.movieCreator.create({
        data: {
          movieId: created.id,
          creatorId: creator.id,
          role: 'DIRECTOR',
        },
      });
    }
  }

  return movieIdBySlug;
}

/** 劇場・スクリーン・座席を登録する */
async function seedTheatersScreensAndSeats() {
  const theaterIdBySlug = new Map();
  const screenIdByKey = new Map();
  let globalScreenNumber = 1;

  for (const theater of theaters) {
    const createdTheater = await prisma.theater.create({
      data: {
        name: theater.name,
        description: theater.description,
        imageUrl: theater.heroImage,
      },
    });
    theaterIdBySlug.set(theater.id, createdTheater.id);
  }

  for (const schedule of schedules) {
    const theaterSlug = schedule.theaterId;
    const screenKey = `${theaterSlug}:${schedule.screen}`;
    const layout = SEAT_LAYOUTS[theaterSlug];

    if (!layout || screenIdByKey.has(screenKey)) continue;

    const screen = await prisma.screen.create({
      data: {
        theaterId: theaterIdBySlug.get(theaterSlug),
        screenNumber: globalScreenNumber,
        conceptName: `${THEATER_CONCEPT_NAMES[theaterSlug]} ${parseScreenLabel(schedule.screen)}`,
        description: `${schedule.screen} / ${THEATER_CONCEPT_NAMES[theaterSlug]} Theater`,
        imageUrl: `/images/${theaterSlug}/seatmap.png`,
        seatCount: seatCountForTheater(theaterSlug),
      },
    });

    globalScreenNumber += 1;
    screenIdByKey.set(screenKey, screen.id);

    const seats = [];
    for (const row of layout.rows) {
      for (let number = 1; number <= layout.seatsPerRow; number += 1) {
        seats.push({
          screenId: screen.id,
          rowLabel: row,
          seatNumber: number,
          isPremium: row === 'A' || row === 'B',
          isAccessible: row === layout.rows[layout.rows.length - 1] && number <= 2,
        });
      }
    }

    await prisma.seat.createMany({ data: seats });
  }

  return screenIdByKey;
}

/** 上映回を登録する */
async function seedScreenings(movieIdBySlug, screenIdByKey) {
  const screenings = [];

  for (const dayOffset of SCREENING_DAY_OFFSETS) {
    const screeningDate = addDays(BASE_SCREENING_DATE, dayOffset);

    for (const schedule of schedules) {
      const screenId = screenIdByKey.get(`${schedule.theaterId}:${schedule.screen}`);
      if (!screenId) continue;

      for (const show of schedule.shows) {
        const movieId = movieIdBySlug.get(show.movieId);
        if (!movieId) continue;

        const startTime = toDateTime(screeningDate, show.start);
        const endTime = addMinutes(startTime, show.duration);

        screenings.push({
          movieId,
          screenId,
          startTime,
          endTime,
          format: toScreeningFormat(show.format),
          status: 'SCHEDULED',
        });
      }
    }
  }

  await prisma.screening.createMany({ data: screenings });
}

/** 2本目割引と館内フードのデータを登録する */
async function seedSecondMovieAndConcession() {
  const screens = await prisma.screen.findMany({ orderBy: { screenNumber: 'asc' } });
  const walkPairs = [];
  for (const from of screens) {
    for (const to of screens) {
      if (from.id === to.id) continue;
      const matrix = {
        Starry: { Starry: 0, Abyss: 2, Cyber: 3 },
        Abyss: { Starry: 2, Abyss: 0, Cyber: 2 },
        Cyber: { Starry: 3, Abyss: 2, Cyber: 0 },
      };
      walkPairs.push({
        fromScreenId: from.id,
        toScreenId: to.id,
        walkMinutes: matrix[from.conceptName]?.[to.conceptName] ?? 3,
      });
    }
  }
  await prisma.screenTransferTime.createMany({ data: walkPairs });

  for (const screen of screens) {
    await prisma.pickupCounter.createMany({
      data: [
        {
          screenId: screen.id,
          name: `${screen.conceptName} 受取A`,
          locationLabel: `${screen.conceptName} スクリーン入口左`,
          sortOrder: 1,
        },
        {
          screenId: screen.id,
          name: `${screen.conceptName} 受取B`,
          locationLabel: `${screen.conceptName} スクリーン入口右`,
          sortOrder: 2,
        },
      ],
    });
  }

  await prisma.concessionProduct.createMany({
    data: [
      { slug: 'cola-m', nameJa: 'コーラ M', category: 'ドリンク', price: 450, sortOrder: 1 },
      { slug: 'lemon-s', nameJa: 'レモンスカッシュ', category: 'ドリンク', price: 480, sortOrder: 2 },
      { slug: 'coffee-hot', nameJa: 'ホットコーヒー', category: 'ドリンク', price: 420, sortOrder: 3 },
      { slug: 'popcorn-s', nameJa: 'ポップコーン S', category: 'スナック', price: 520, sortOrder: 4 },
      { slug: 'popcorn-l', nameJa: 'ポップコーン L', category: 'スナック', price: 680, sortOrder: 5 },
      { slug: 'nachos', nameJa: 'ナチョス', category: 'フード', price: 780, sortOrder: 6 },
      { slug: 'hotdog', nameJa: 'ホットドッグ', category: 'フード', price: 650, sortOrder: 7 },
      { slug: 'churro', nameJa: 'チュロス', category: 'スイーツ', price: 480, sortOrder: 8 },
    ],
  });
}

/** デモ用の会員を登録する */
async function seedDemoUsers() {
  const bcrypt = require('bcryptjs');
  const passwordHash = await bcrypt.hash('demo1234', 10);
  const accounts = [
    { email: 'demo-a@halcinema.test', name: 'デモユーザーA', role: 'MEMBER' },
    { email: 'demo-b@halcinema.test', name: 'デモユーザーB', role: 'MEMBER' },
    { email: 'demo-c@halcinema.test', name: 'デモユーザーC', role: 'MEMBER' },
    // 利用停止中の会員（会員一覧・ログイン拒否の確認用）
    { email: 'demo-suspended@halcinema.test', name: 'デモ停止会員', role: 'MEMBER', status: 'SUSPENDED', suspendedReason: 'デモ用：利用規約に違反したため' },
    { email: 'demo-admin@halcinema.test', name: 'デモ管理者', role: 'ADMIN' },
    // 映画情報管理システム（/admin）の運営スタッフ確認用
    { email: 'demo-staff@halcinema.test', name: 'デモスタッフ', role: 'STAFF' },
  ];

  for (const account of accounts) {
    const memberId = `M${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`.slice(0, 20);
    await prisma.user.upsert({
      where: { email: account.email },
      create: {
        memberId,
        email: account.email,
        passwordHash,
        name: account.name,
        role: account.role,
        status: account.status ?? 'ACTIVE',
        suspendedReason: account.suspendedReason ?? null,
        suspendedAt: account.status === 'SUSPENDED' ? new Date() : null,
      },
      update: {
        name: account.name,
        role: account.role,
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
        status: account.status ?? 'ACTIVE',
        suspendedReason: account.suspendedReason ?? null,
        suspendedAt: account.status === 'SUSPENDED' ? new Date() : null,
      },
    });
  }
}

/**
 * 映画情報管理システム（/admin）のデモデータ。
 *  - 推し登録（予約サイトに登録画面がないので、ここで作る）
 *  - 今日の上映に、支払い済みの予約（売上サマリー・予約一覧・会員詳細）と、キャンセル済みの予約
 *  - 成立した座席交換（APPROVED）1件
 *  - お知らせ：下書き・予約配信・配信済みが1件ずつ
 * 利用停止中の会員は seedDemoUsers で作る。
 */
async function seedAdminDemoData() {
  const user = async (email) => prisma.user.findUniqueOrThrow({ where: { email } });
  const [a, b, c, admin] = await Promise.all([
    user('demo-a@halcinema.test'),
    user('demo-b@halcinema.test'),
    user('demo-c@halcinema.test'),
    user('demo-admin@halcinema.test'),
  ]);

  // 推し登録：監督（人物）を数名の会員が登録している
  const creators = await prisma.creator.findMany({ orderBy: { id: 'asc' }, take: 6 });
  const favorites = [
    [a, [0, 1, 2]],
    [b, [0, 3]],
    [c, [1]],
  ];
  await prisma.userFavorite.createMany({
    data: favorites.flatMap(([member, indexes]) => indexes.filter((i) => creators[i]).map((i) => ({ userId: member.id, creatorId: creators[i].id }))),
  });

  // 予約：今日の上映から、スクリーンの種類（Starry／Abyss／Cyber）ごとに2回ずつ選ぶ
  const dayStart = toDateTime(BASE_SCREENING_DATE, '00:00');
  const todays = await prisma.screening.findMany({
    where: { startTime: { gte: dayStart, lt: addMinutes(dayStart, 24 * 60) }, status: 'SCHEDULED' },
    include: { screen: true },
    orderBy: { startTime: 'asc' },
  });
  const pick = (type) => todays.filter((s) => s.screen.conceptName.startsWith(type)).slice(0, 2);
  const [st1, st2] = pick('Starry');
  const [ab1, ab2] = pick('Abyss');
  const [cy1] = pick('Cyber');
  if (!st1 || !ab1 || !cy1) {
    console.warn('今日の上映が足りないため、予約のデモデータは作りません');
  } else {
    const ticketTypes = await prisma.ticketType.findMany({ orderBy: { id: 'asc' } });
    const price = (i) => ticketTypes[i].basePrice;
    let seq = 0;

    // 予約を作る。seats は [座席のインデックス, 券種のインデックス] の並び
    const book = async ({ member, guest, screening, seats, status = 'CONFIRMED', second = false }) => {
      const seatRows = await prisma.seat.findMany({ where: { screenId: screening.screenId }, orderBy: { id: 'asc' } });
      const total = seats.reduce((sum, [, t]) => sum + price(t), 0);
      const paid = status === 'CONFIRMED';
      const booking = await prisma.booking.create({
        data: {
          userId: member?.id ?? null,
          screeningId: screening.id,
          bookingNumber: `HAL-DEMO-${String(++seq).padStart(3, '0')}`,
          bookingType: member ? 'MEMBER' : 'GUEST',
          guestName: guest?.name ?? null,
          guestEmail: guest?.email ?? null,
          totalAmount: total,
          paymentMethod: 'CREDIT_CARD',
          paymentStatus: paid ? 'COMPLETED' : 'REFUNDED',
          status,
          cancelledAt: paid ? null : new Date(),
          isSecondMovie: second,
          bookingSeats: { create: seats.map(([s, t]) => ({ screeningId: screening.id, seatId: seatRows[s].id, ticketTypeId: ticketTypes[t].id, unitPrice: price(t) })) },
        },
        include: { bookingSeats: true },
      });
      await prisma.payment.create({
        data: {
          bookingId: booking.id,
          provider: 'mock',
          providerTransactionId: `demo-${booking.bookingNumber}`,
          method: 'CREDIT_CARD',
          amount: total,
          status: paid ? 'COMPLETED' : 'REFUNDED',
          paidAt: new Date(),
          refundedAt: paid ? null : new Date(),
        },
      });
      return booking;
    };

    const b1 = await book({ member: a, screening: st1, seats: [[12, 0], [13, 0]] });
    const b2 = await book({ member: b, screening: st1, seats: [[24, 0]] });
    await book({ member: a, screening: ab1, seats: [[22, 1]] });
    await book({ member: c, screening: cy1, seats: [[11, 0], [12, 3]] });
    await book({ guest: { name: 'デモゲスト', email: 'guest@halcinema.test' }, screening: ab2 ?? ab1, seats: [[30, 0]] });
    await book({ member: b, screening: st2 ?? st1, seats: [[40, 0]], status: 'CANCELLED' });

    // 座席交換：デモユーザーA（申請側）とデモユーザーB（受けた側）が席を入れ替えた。追加料金100円・キャッシュバック100円
    const reqSeat = b1.bookingSeats[0];
    const tgtSeat = b2.bookingSeats[0];
    await prisma.bookingSeat.update({ where: { id: reqSeat.id }, data: { seatId: tgtSeat.seatId } });
    await prisma.bookingSeat.update({ where: { id: tgtSeat.id }, data: { seatId: reqSeat.seatId } });
    await prisma.seatMoveRequest.create({
      data: {
        requesterUserId: a.id,
        screeningId: st1.id,
        requesterBookingSeatId: reqSeat.id,
        targetBookingSeatId: tgtSeat.id,
        requesterBookingId: b1.id,
        targetBookingId: b2.id,
        fee: 100,
        cashbackAmount: 100,
        status: 'APPROVED',
        respondedAt: new Date(),
      },
    });
  }

  // お知らせ：下書き・予約配信・配信済みを1件ずつ
  const tomorrow10 = toDateTime(addDays(BASE_SCREENING_DATE, 1), '10:00');
  await prisma.memberAnnouncement.create({
    data: { title: '年末年始の営業時間のお知らせ（下書き）', body: '年末年始の営業時間は、後日あらためてお知らせします。', target: 'ALL_MEMBERS', status: 'DRAFT', createdById: admin.id },
  });
  await prisma.memberAnnouncement.create({
    data: {
      title: '推しの監督の新作情報（予約配信）',
      body: '推し登録をしている監督の新作について、お知らせします。',
      target: 'CREATOR_FANS',
      targetCreatorId: creators[0]?.id ?? null,
      status: 'SCHEDULED',
      scheduledAt: tomorrow10,
      createdById: admin.id,
    },
  });
  const sent = await prisma.memberAnnouncement.create({
    data: {
      title: 'HAL CINEMA 冬の上映ラインナップ',
      body: '冬の上映ラインナップを公開しました。\nぜひご覧ください。',
      target: 'ALL_MEMBERS',
      status: 'SENT',
      sentAt: new Date(),
      recipientCount: 3,
      createdById: admin.id,
    },
  });
  await prisma.userNotification.createMany({
    data: [a, b, c].map((member) => ({ userId: member.id, kind: 'GENERAL', title: sent.title, body: sent.body, announcementId: sent.id })),
  });
}

/** 料金設定を登録する（1行だけ持つ） */
async function seedPriceSetting() {
  await prisma.priceSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

/** シード全体を実行する */
async function main() {
  await clearReservationData();
  await seedTicketTypes();
  await seedPriceSetting();
  const movieIdBySlug = await seedMovies();
  const screenIdByKey = await seedTheatersScreensAndSeats();
  await seedScreenings(movieIdBySlug, screenIdByKey);
  await seedSecondMovieAndConcession();
  await seedDemoUsers();
  await seedAdminDemoData();

  const counts = {
    movies: await prisma.movie.count(),
    theaters: await prisma.theater.count(),
    screens: await prisma.screen.count(),
    seats: await prisma.seat.count(),
    screenings: await prisma.screening.count(),
    ticketTypes: await prisma.ticketType.count(),
    pickupCounters: await prisma.pickupCounter.count(),
    concessionProducts: await prisma.concessionProduct.count(),
    demoUsers: await prisma.user.count({
      where: { email: { endsWith: '@halcinema.test' } },
    }),
    bookings: await prisma.booking.count(),
    favorites: await prisma.userFavorite.count(),
    announcements: await prisma.memberAnnouncement.count(),
  };

  console.log('Seed completed:', counts);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
