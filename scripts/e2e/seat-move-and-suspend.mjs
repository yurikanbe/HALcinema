// 結合テスト：別の席への移動と、利用停止時のログアウト（起動中のサーバーと DB を使う）
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
if (process.env.E2E_ALLOW_DB_WRITE !== '1') {
  console.error('このテストは DB に予約を作ります。実行するときは E2E_ALLOW_DB_WRITE=1 を付けてください。');
  process.exit(1);
}
const prisma = new PrismaClient();
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

/** 結果を表示する */
function check(name, ok, detail = '') {
  console.log(`${ok ? 'OK ' : 'NG '} ${name}${detail ? ` | ${detail}` : ''}`);
}

/** Cookie を持つ簡易クライアント */
function client() {
  const jar = new Map();
  /** リクエストを送る */
  const req = async (path, opts = {}) => {
    const headers = { ...(opts.headers ?? {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    const res = await fetch(BASE + path, { ...opts, headers, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  };
  /** 会員としてログインする */
  const login = async (email) => {
    const { json } = await req('/api/auth/csrf');
    await req('/api/auth/callback/credentials', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrfToken: json.csrfToken, email, password: 'demo1234', json: 'true' }),
    });
    return (await req('/api/auth/session')).json?.user ?? null;
  };
  /** JSON を POST する */
  const post = (path, data) =>
    req(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  return { req, login, post };
}

(async () => {
  // 先約者（demo-a）の、交換で取られた予約の状態
  const lastMove = await prisma.seatMoveRequest.findFirst({
    where: { status: 'APPROVED', targetBooking: { user: { email: 'demo-a@halcinema.test' } } },
    orderBy: { id: 'desc' },
    include: { targetBooking: true },
  });
  check('7a 譲ってキャンセルの承認後、先約者の予約はキャンセル・返金になる',
    lastMove?.targetBooking.status === 'CANCELLED' && lastMove?.targetBooking.paymentStatus === 'REFUNDED',
    `状態=${lastMove?.targetBooking.status} 支払=${lastMove?.targetBooking.paymentStatus}`);

  // 別の席へ移す承認（移動先に期限切れの押さえを置いておく）
  const a = client();
  const b = client();
  await a.login('demo-a@halcinema.test');
  await b.login('demo-b@halcinema.test');
  const screening = await prisma.screening.findFirst({
    where: { status: 'SCHEDULED', startTime: { gt: new Date(Date.now() + 3 * 3600e3) }, movie: { isActive: true } },
    orderBy: { startTime: 'asc' },
  });
  const sid = screening.id.toString();
  const general = (await prisma.ticketType.findMany({ where: { isActive: true }, orderBy: { basePrice: 'desc' } }))[0];
  const seats = (await a.req(`/api/screenings/${sid}/seats`)).json.seats.filter((s) => s.status === 'AVAILABLE' && !s.isPremium);
  const [sA, sB, sNew] = seats;
  const ab = await a.post('/api/bookings', { screeningId: sid, seats: [{ seatId: sA.id, ticketTypeId: general.id.toString() }] });
  await a.post(`/api/bookings/${ab.json.booking.id}/payments`, { method: 'CREDIT_CARD', provider: 'mock' });
  const aSeat = await prisma.bookingSeat.findFirst({ where: { bookingId: BigInt(ab.json.booking.id) } });
  const mv = await b.post('/api/seat-moves', { screeningId: sid, targetBookingSeatId: aSeat.id.toString() });
  const reqId = mv.json.seatMoveRequest.id;
  const bb = await b.post('/api/bookings', {
    screeningId: sid,
    seats: [{ seatId: sB.id, ticketTypeId: general.id.toString() }],
    seatMoveRequestIds: [reqId],
    buyoutTickets: [{ requestId: reqId, ticketTypeId: general.id.toString() }],
  });
  await b.post(`/api/bookings/${bb.json.booking.id}/payments`, { method: 'CREDIT_CARD', provider: 'mock' });
  // 移動先の席に、誰も決済しなかった期限切れの押さえを作る
  const stale = await prisma.screeningSeatLock.create({
    data: { screeningId: screening.id, seatId: BigInt(sNew.id), status: 'HELD', expiresAt: new Date(Date.now() - 60e3) },
  });
  const resp = await a.post(`/api/seat-moves/${reqId}/respond`, { action: 'approve_reseat', newSeatId: sNew.id });
  const aAfter = await prisma.bookingSeat.findMany({ where: { bookingId: BigInt(ab.json.booking.id) } });
  const newLock = await prisma.screeningSeatLock.findFirst({ where: { screeningId: screening.id, seatId: BigInt(sNew.id) } });
  const oldLock = await prisma.screeningSeatLock.findFirst({ where: { screeningId: screening.id, seatId: BigInt(sA.id) } });
  check('7b 期限切れの押さえしかない席へ「別の席へ移動」で承認できる',
    resp.status === 200 && aAfter[0]?.seatId.toString() === sNew.id && newLock?.id !== stale.id && newLock?.status === 'CONFIRMED',
    `承認${resp.status} ${resp.json?.error ?? ''} 先約者の席=${aAfter.map((x) => x.seatId)} 移動先の押さえ=${newLock?.status}`);
  check('7c 元の席は依頼者のものとして確定で押さえられる',
    oldLock?.bookingId?.toString() === bb.json.booking.id && oldLock?.status === 'CONFIRMED' && oldLock?.expiresAt === null,
    `元の席の押さえ=${oldLock?.status} 予約=${oldLock?.bookingId}`);
  console.log('作成した予約番号', ab.json.booking.bookingNumber, bb.json.booking.bookingNumber);

  // 利用停止にすると、ログイン中でも約1分でセッションが無効になる
  const target = await prisma.user.findUnique({ where: { email: 'demo-b@halcinema.test' } });
  try {
    await prisma.user.update({ where: { id: target.id }, data: { status: 'SUSPENDED', suspendedReason: '動作確認', suspendedAt: new Date() } });
    await new Promise((r) => setTimeout(r, 65_000));
    const s = (await b.req('/api/auth/session')).json;
    check('8 利用停止にすると約1分でログアウト状態になる', !s?.user, s?.user ? 'まだログイン中' : 'セッションなし');
  } finally {
    await prisma.user.update({ where: { id: target.id }, data: { status: 'ACTIVE', suspendedReason: null, suspendedAt: null } });
    console.log('demo-b を利用中に戻しました');
  }
  await prisma.$disconnect();
})().catch(async (e) => {
  console.error('ERROR', e);
  await prisma.$disconnect();
  process.exit(1);
});
