import { getSessionUser } from '@/lib/api/session';

// 本人確認に使う予約の項目
interface BookingOwner {
  userId: string | null;
  bookingNumber: string;
  guestEmail: string | null;
}

// ゲストが本人確認のために送る値
export interface GuestCredential {
  bookingNumber?: unknown;
  guestEmail?: unknown;
}

/** 予約を操作してよい本人か（会員は本人のみ、ゲストは予約番号とメールアドレスの一致） */
export async function canAccessBooking(booking: BookingOwner, guest: GuestCredential = {}): Promise<boolean> {
  if (booking.userId) {
    const sessionUser = await getSessionUser();
    return sessionUser?.id === booking.userId;
  }
  const bookingNumber = typeof guest.bookingNumber === 'string' ? guest.bookingNumber.trim() : '';
  const guestEmail = typeof guest.guestEmail === 'string' ? guest.guestEmail.trim().toLowerCase() : '';
  return (
    bookingNumber !== '' &&
    guestEmail !== '' &&
    bookingNumber === booking.bookingNumber &&
    guestEmail === (booking.guestEmail ?? '').trim().toLowerCase()
  );
}
