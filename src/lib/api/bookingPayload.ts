export interface CreateBookingSeatInput {
  seatId: string | number;
  ticketTypeId: string | number;
}

export interface BuyoutTicketInput {
  requestId: string | number;
  ticketTypeId: string | number;
}

export interface CreateBookingPayload {
  screeningId?: string | number;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  paymentMethod?: 'CREDIT_CARD' | 'QR';
  seats?: CreateBookingSeatInput[];
  seatMoveRequestIds?: Array<string | number>;
  buyoutTickets?: BuyoutTicketInput[];
}

// 入力の ID が不正なときのエラー（API では 400 で返す）
export class InvalidIdError extends Error {}

/** 正の整数の ID にする（不正なら InvalidIdError） */
export function asBigIntId(value: unknown, fieldName: string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return BigInt(value);
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return BigInt(value);
  throw new InvalidIdError(`${fieldName} の指定が正しくありません`);
}

/** 省略可の ID にする（空なら null） */
export function optionalBigIntId(value: unknown, fieldName: string): bigint | null {
  if (value === undefined || value === null || value === '') return null;
  return asBigIntId(value, fieldName);
}

/** 予約作成の入力を確かめる */
export function assertCreateBookingPayload(value: unknown): CreateBookingPayload {
  if (!value || typeof value !== 'object') {
    throw new Error('リクエストの形式が正しくありません');
  }

  const payload = value as CreateBookingPayload;

  if (!payload.screeningId) {
    throw new Error('上映回を指定してください');
  }

  const seats = Array.isArray(payload.seats) ? payload.seats : [];
  const seatMoveRequestIds = Array.isArray(payload.seatMoveRequestIds) ? payload.seatMoveRequestIds : [];

  if (seats.length === 0 && seatMoveRequestIds.length === 0) {
    throw new Error('座席を1席以上選択してください');
  }

  if (seats.length > 6) {
    throw new Error('1回の予約で選べるのは6席までです');
  }

  for (const seat of seats) {
    if (!seat || typeof seat !== 'object') {
      throw new Error('座席の指定が正しくありません');
    }
    asBigIntId(seat.seatId, 'seatId');
    asBigIntId(seat.ticketTypeId, 'ticketTypeId');
  }

  for (const requestId of seatMoveRequestIds) {
    asBigIntId(requestId, 'seatMoveRequestId');
  }

  const buyoutTickets = Array.isArray(payload.buyoutTickets) ? payload.buyoutTickets : [];
  for (const item of buyoutTickets) {
    if (!item || typeof item !== 'object') {
      throw new Error('交換席の券種の指定が正しくありません');
    }
    asBigIntId(item.requestId, 'requestId');
    asBigIntId(item.ticketTypeId, 'ticketTypeId');
  }

  return { ...payload, seats, seatMoveRequestIds, buyoutTickets };
}

/** 予約番号を作る */
export function createBookingNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
  return `HAL-${timestamp}-${random}`;
}
