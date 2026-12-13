import { calcSeatPrice, PREMIUM_SURCHARGE, TICKET_TYPES, type TicketType } from '@/lib/booking/reserveData';

/** 券種と席の種類から、1席の料金を出す（上映回の料金設定を優先する） */
export function seatPriceOf(ticketTypes: TicketType[], ticketTypeId: string, isPremium: boolean): number {
  const ticket = ticketTypes.find((t) => t.id === ticketTypeId) ?? TICKET_TYPES.find((t) => t.id === ticketTypeId);
  if (!ticket) return calcSeatPrice(ticketTypeId, isPremium);
  return ticket.basePrice + (isPremium ? PREMIUM_SURCHARGE : 0);
}

/** 画面の券種 ID を DB の ID にする */
export function ticketDbIdOf(ticketTypes: TicketType[], ticketTypeId: string): string {
  return ticketTypes.find((t) => t.id === ticketTypeId)?.dbId ?? ticketTypeId;
}
