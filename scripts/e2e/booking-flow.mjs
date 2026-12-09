// 結合テスト：予約・選び直し・譲渡・決済（起動中のサーバーと DB を使う）
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
if (process.env.E2E_ALLOW_DB_WRITE !== '1') {
  console.error('このテストは DB に予約を作ります。実行するときは E2E_ALLOW_DB_WRITE=1 を付けてください。');
  process.exit(1);
}
const prisma = new PrismaClient();

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const PASS = 'demo1234';
const results = [];

/** 結果を記録する */
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'OK ' : 'NG '} ${name}${detail ? ` | ${detail}` : ''}`);
}

/** Cookie を持つ簡易クライアント */
function client() {
  const jar = new Map();
  /** Cookie を保存する */
  const store = (res) => {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
  };
  /** リクエストを送る */
  const req = async (path, opts = {}) => {
    const headers = { ...(opts.headers ?? {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    const res = await fetch(BASE + path, { ...opts, headers, redirect: 'manual' });
    store(res);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  };
  /** 会員としてログインする */
  const login = async (email, password = PASS) => {
    const { json } = await req('/api/auth/csrf');
    const body = new URLSearchParams({ csrfToken: json.csrfToken, email, password, json: 'true' });
    await req('/api/auth/callback/credentials', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    const s = await req('/api/auth/session');
    return s.json?.user ?? null;
  };
  /** JSON を POST する */
  const post = (path, data, method = 'POST') =>
    req(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  return { req, login, post };
}

/** 空席を n 個返す */
async function freeSeats(screeningId, n, exclude = []) {
  const c = client();
  const { json } = await c.req(`/api/screenings/${screeningId}/seats`);
  return json.seats.filter((s) => s.status === 'AVAILABLE' && !s.isPremium && !exclude.includes(s.id)).slice(0, n);
}

(async () => {
  const now = new Date();
  const screening = await prisma.screening.findFirst({
    where: { status: 'SCHEDULED', startTime: { gt: new Date(now.getTime() + 3 * 3600e3) }, movie: { isActive: true } },
    orderBy: { startTime: 'asc' },
    include: { movie: true, screen: { include: { theater: true } } },
  });
  const sid = screening.id.toString();
  console.log('上映回', sid, screening.movie.titleJa, screening.screen.theater?.name, screening.startTime.toISOString());
  const tickets = await prisma.ticketType.findMany({ where: { isActive: true }, orderBy: { basePrice: 'desc' } });
  const general = tickets[0];
  const cheaper = tickets[tickets.length - 1];
  const created = [];

  // 1. ゲスト購入
  {
    const g = client();
    const [seat] = await freeSeats(sid, 1);
    const b = await g.post('/api/bookings', {
      screeningId: sid,
      seats: [{ seatId: seat.id, ticketTypeId: general.id.toString() }],
      guestName: '確認用ゲスト',
      guestEmail: 'guest-check@halcinema.test',
    });
    const booking = b.json?.booking;
    const p = booking
      ? await g.post(`/api/bookings/${booking.id}/payments`, {
          method: 'CREDIT_CARD', provider: 'mock', bookingNumber: booking.bookingNumber, guestEmail: 'guest-check@halcinema.test',
        })
      : { status: b.status, json: b.json };
    const row = booking && await prisma.booking.findUnique({ where: { id: BigInt(booking.id) } });
    created.push(booking?.bookingNumber);
    check('1 ゲストが席を選んで購入・決済できる', p.status === 200 && row?.status === 'CONFIRMED' && row?.bookingType === 'GUEST' && row?.guestEmail === 'guest-check@halcinema.test',
      `作成${b.status} 決済${p.status} ${p.json?.error ?? ''} 種別=${row?.bookingType} 状態=${row?.status}`);
  }

  // 2. 選び直しで前の席の料金が残らない（demo-a）
  const a = client();
  await a.login('demo-a@halcinema.test');
  let aSeat2, aBookingSeatId;
  {
    const [s1, s2] = await freeSeats(sid, 2);
    aSeat2 = s2;
    const r1 = await a.post('/api/bookings', { screeningId: sid, seats: [{ seatId: s1.id, ticketTypeId: general.id.toString() }] });
    const r2 = await a.post('/api/bookings', { screeningId: sid, seats: [{ seatId: s2.id, ticketTypeId: general.id.toString() }] });
    const id = BigInt(r2.json.booking.id);
    const seats2 = await prisma.bookingSeat.findMany({ where: { bookingId: id } });
    const lockS1 = await prisma.screeningSeatLock.findFirst({ where: { screeningId: screening.id, seatId: BigInt(s1.id) } });
    check('2a 別の席に選び直すと前の席が外れ、押さえも解除される', [200, 201].includes(r1.status) && seats2.length === 1 && seats2[0].seatId.toString() === s2.id && !lockS1,
      `席=${seats2.map((x) => x.seatId).join(',')} s1の押さえ=${lockS1 ? 'あり' : 'なし'}`);
    const total1 = (await prisma.booking.findUnique({ where: { id } })).totalAmount;
    const r3 = await a.post('/api/bookings', { screeningId: sid, seats: [{ seatId: s2.id, ticketTypeId: cheaper.id.toString() }] });
    const seats3 = await prisma.bookingSeat.findMany({ where: { bookingId: id } });
    const total2 = (await prisma.booking.findUnique({ where: { id } })).totalAmount;
    check('2b 同じ席で券種を変えると新しい料金になる', [200, 201].includes(r3.status) && seats3.length === 1 && total2 < total1,
      `${general.nameJa} ${total1}円 → ${cheaper.nameJa} ${total2}円`);
    const pay = await a.post(`/api/bookings/${id}/payments`, { method: 'CREDIT_CARD', provider: 'mock' });
    created.push(pay.json?.booking?.bookingNumber);
    aBookingSeatId = seats3[0].id.toString();
    check('2c 選び直した予約を決済できる', pay.status === 200, `決済${pay.status} 合計=${total2}円`);
  }

  // 3. 大文字を含むメールアドレスでログイン
  const b = client();
  {
    const user = await b.login('Demo-B@HalCinema.TEST');
    check('3 大文字を含むメールアドレスでログインできる', !!user, user ? 'ログイン成功' : '失敗');
  }

  // 4. 譲渡：前払いで決済済みの依頼者が承認後も席を確定で持つ・合計が二重にならない
  let bBookingId;
  {
    const req = await b.post('/api/seat-moves', { screeningId: sid, targetBookingSeatId: aBookingSeatId });
    const reqId = req.json?.seatMoveRequest?.id;
    const [s3] = await freeSeats(sid, 1);
    const book = await b.post('/api/bookings', {
      screeningId: sid,
      seats: [{ seatId: s3.id, ticketTypeId: general.id.toString() }],
      seatMoveRequestIds: [reqId],
      buyoutTickets: [{ requestId: reqId, ticketTypeId: general.id.toString() }],
    });
    bBookingId = book.json?.booking?.id;
    const pay = await b.post(`/api/bookings/${bBookingId}/payments`, { method: 'CREDIT_CARD', provider: 'mock' });
    created.push(pay.json?.booking?.bookingNumber);
    const paidTotal = pay.json?.booking?.totalAmount;
    const resp = await a.post(`/api/seat-moves/${reqId}/respond`, { action: 'approve_cancel' });
    const lock = await prisma.screeningSeatLock.findFirst({ where: { screeningId: screening.id, seatId: BigInt(aSeat2.id) } });
    const bRow = await prisma.booking.findUnique({ where: { id: BigInt(bBookingId) }, include: { bookingSeats: true } });
    const move = await prisma.seatMoveRequest.findUnique({ where: { id: BigInt(reqId) } });
    const expected = bRow.bookingSeats.reduce((s, x) => s + x.unitPrice, 0) + move.fee;
    check('4a 譲渡リクエスト送信・前払い決済・承認ができる', req.status === 201 && pay.status === 200 && resp.status === 200,
      `送信${req.status} 決済${pay.status} 承認${resp.status} ${resp.json?.error ?? ''}`);
    check('4b 決済済みの依頼者が受け取った席は確定で押さえられる（15分で切れない）', lock?.status === 'CONFIRMED' && lock?.expiresAt === null && lock?.bookingId?.toString() === bBookingId,
      `押さえ=${lock?.status} 期限=${lock?.expiresAt}`);
    check('4c 承認後の依頼者の合計に前払い分が二重に入らない', bRow.totalAmount === paidTotal && bRow.totalAmount === expected,
      `決済額=${paidTotal} 承認後の合計=${bRow.totalAmount} 席の合計＋手数料=${expected}`);
    check('4d 受け取った席が記録される', move.requesterBookingSeatId != null);
  }

  // 5. 取り消しで未決済の仮予約の合計が戻る ＋ 6. 期限切れの決済で EXPIRED になる（demo-a が依頼者）
  {
    const guestSeat = await prisma.bookingSeat.findFirst({
      where: { screeningId: screening.id, booking: { guestEmail: 'guest-check@halcinema.test', status: 'CONFIRMED' } },
    });
    const req = await a.post('/api/seat-moves', { screeningId: sid, targetBookingSeatId: guestSeat.id.toString() });
    const reqId = req.json?.seatMoveRequest?.id;
    const [s4] = await freeSeats(sid, 1);
    const book = await a.post('/api/bookings', {
      screeningId: sid,
      seats: [{ seatId: s4.id, ticketTypeId: general.id.toString() }],
      seatMoveRequestIds: [reqId],
      buyoutTickets: [{ requestId: reqId, ticketTypeId: general.id.toString() }],
    });
    const id = BigInt(book.json.booking.id);
    const before = (await prisma.booking.findUnique({ where: { id } })).totalAmount;
    const del = await a.req(`/api/seat-moves/${reqId}`, { method: 'DELETE' });
    const after = (await prisma.booking.findUnique({ where: { id } })).totalAmount;
    const seatOnly = (await prisma.bookingSeat.aggregate({ where: { bookingId: id }, _sum: { unitPrice: true } }))._sum.unitPrice;
    check('5 リクエストを取り消すと未決済の仮予約の合計から前払い・手数料が外れる', del.status === 200 && after === seatOnly && after < before,
      `取消${del.status} 取消前=${before} 取消後=${after} 席のみ=${seatOnly}`);

    await prisma.booking.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 60e3) } });
    const pay = await a.post(`/api/bookings/${id}/payments`, { method: 'CREDIT_CARD', provider: 'mock' });
    const row = await prisma.booking.findUnique({ where: { id } });
    const locks = await prisma.screeningSeatLock.count({ where: { bookingId: id } });
    check('6 期限切れの予約を決済すると断られ、EXPIRED になり押さえも消える', pay.status === 400 && row.status === 'EXPIRED' && locks === 0,
      `決済${pay.status}「${pay.json?.error}」 状態=${row.status} 押さえ=${locks}`);
  }

  // 9. 館内フードの数量チェック
  {
    const r = await a.post('/api/concession/orders', { pickupCounterId: '1', items: [{ productId: '1', quantity: 'x' }] });
    check('9 数量が不正な注文は分かりやすいエラーになる', r.status === 400 && r.json?.error === '数量は1〜10の整数で指定してください', `${r.status}「${r.json?.error}」`);
  }

  console.log('作成した予約番号', created.filter(Boolean).join(', '));
  console.log(`結果: ${results.filter((r) => r.ok).length}/${results.length} OK`);
  await prisma.$disconnect();
  if (results.some((r) => !r.ok)) process.exit(1);
})().catch(async (e) => {
  console.error('ERROR', e);
  await prisma.$disconnect();
  process.exit(1);
});
