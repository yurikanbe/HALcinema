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

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

const BASE_SCREENING_DATE = toIsoDate(new Date());
const SCREENING_DAY_OFFSETS = [0, 1, 2, 3];

function toDirectors(value) {
  if (!value) return '';
  return Array.isArray(value) ? value.join(', ') : value;
}

function toReleaseDate(year) {
  if (!year) return null;
  return new Date(`${year}-01-01T00:00:00.000Z`);
}

function toScreeningFormat(format) {
  if (format.includes('吹替')) return 'DUBBED';
  if (format.includes('字幕')) return 'SUBTITLED';
  return 'ORIGINAL';
}

function toDateTime(date, time) {
  return new Date(`${date}T${time}:00+09:00`);
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function parseScreenLabel(screen) {
  const match = screen.match(/(\d+)/);
  return match ? Number(match[1]) : 1;
}

function seatCountForTheater(theaterId) {
  const layout = SEAT_LAYOUTS[theaterId];
  return layout.rows.length * layout.seatsPerRow;
}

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

async function seedTicketTypes() {
  await prisma.ticketType.createMany({
    data: TICKET_TYPES.map((ticketType) => ({
      nameJa: ticketType.nameJa,
      basePrice: ticketType.basePrice,
      isActive: true,
    })),
  });
}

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
        isActive: movie.status === 'now_showing',
        releaseDate: toReleaseDate(movie.year),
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

async function seedSecondMovieAndConcession(screenIdByKey) {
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

async function seedDemoUsers() {
  const bcrypt = require('bcryptjs');
  const passwordHash = await bcrypt.hash('demo1234', 10);
  const accounts = [
    { email: 'demo-a@halcinema.test', name: 'デモユーザーA', role: 'MEMBER' },
    { email: 'demo-b@halcinema.test', name: 'デモユーザーB', role: 'MEMBER' },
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
      },
      update: {
        name: account.name,
        role: account.role,
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
        status: 'ACTIVE',
      },
    });
  }
}

// 料金設定（映画情報管理システム）は1行だけ持つ
async function seedPriceSetting() {
  await prisma.priceSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

async function main() {
  await clearReservationData();
  await seedTicketTypes();
  await seedPriceSetting();
  const movieIdBySlug = await seedMovies();
  const screenIdByKey = await seedTheatersScreensAndSeats();
  await seedScreenings(movieIdBySlug, screenIdByKey);
  await seedSecondMovieAndConcession(screenIdByKey);
  await seedDemoUsers();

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
