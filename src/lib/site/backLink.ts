// マイページの画面間で「どこから来たか」を渡す値（URL の ?from=）
export type BackFrom = 'mypage' | 'history' | 'ticket' | 'food' | 'after' | 'orders' | 'notifications';

// 戻り先の名前
const BACK_LABEL: Record<BackFrom, string> = {
  mypage: 'マイページ',
  history: '予約履歴',
  ticket: '電子チケット',
  food: '館内フードの注文',
  after: '鑑賞後のご案内',
  orders: 'フード注文履歴',
  notifications: '通知',
};

// 予約ごとの画面（予約 ID が要る戻り先）
const NEEDS_BOOKING: BackFrom[] = ['ticket', 'food', 'after'];

/** 値が戻り先として使えるか */
function isBackFrom(value: string | undefined): value is BackFrom {
  return value !== undefined && Object.prototype.hasOwnProperty.call(BACK_LABEL, value);
}

/** 戻り先の URL */
function backHref(target: BackFrom, bookingId: string): string {
  switch (target) {
    case 'mypage':
      return '/mypage';
    case 'history':
      return '/mypage/history';
    case 'orders':
      return '/mypage/orders';
    case 'notifications':
      return '/mypage/notifications';
    default:
      return `/mypage/history/${bookingId}/${target}`;
  }
}

/** URL に ?from=（と予約 ID）を付ける */
export function withFrom(href: string, from: BackFrom, bookingId?: string): string {
  const query = `from=${from}${bookingId ? `&bookingId=${bookingId}` : ''}`;
  return `${href}${href.includes('?') ? '&' : '?'}${query}`;
}

/** ?from= の値から戻り先のリンクを決める（知らない値や予約が要るのに無いときは既定の戻り先） */
export function backLinkFor(
  from: string | undefined,
  fallback: BackFrom,
  bookingId?: string,
): { href: string; label: string } {
  const validBooking = bookingId && /^\d+$/.test(bookingId) ? bookingId : '';
  const usable = isBackFrom(from) && (!NEEDS_BOOKING.includes(from) || validBooking !== '');
  const target = usable ? from : fallback;
  return { href: backHref(target, validBooking), label: `${BACK_LABEL[target]}に戻る` };
}
