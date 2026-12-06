import type { AmendRoomLineDto, ReservationDetailItem } from '../types/reservations.types.ts';

const MS_PER_DAY = 86_400_000;

export function addUtcDays(dateStr: string, days: number): string {
  const [year = 0, month = 1, day = 1] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * No-Show is allowed on or after the booked hotel-local arrival date.
 */
export function canMarkNoShow(checkInDate: string, hotelDate?: string): boolean {
  if (!hotelDate) return true;
  return checkInDate.slice(0, 10) <= hotelDate;
}

/**
 * Minimum valid departure date when extending a stay: strictly after both the
 * current booked checkout date and the hotel operating day (overstay catch-up).
 */
export function minExtendCheckOutDate(oldCheckOutDate: string, hotelDate?: string): string {
  const oldKey = oldCheckOutDate.slice(0, 10);
  const anchor = hotelDate && hotelDate > oldKey ? hotelDate : oldKey;
  return addUtcDays(anchor, 1);
}

/**
 * Collapse per-room reservation lines into editable `{ roomTypeId, quantity, adults, children }` groups.
 */
export function groupReservationRooms(rooms: ReservationDetailItem['rooms']): AmendRoomLineDto[] {
  const grouped = new Map<string, AmendRoomLineDto>();
  for (const room of rooms) {
    const roomTypeId = String(room.roomType.id);
    const existing = grouped.get(roomTypeId);
    if (existing) {
      existing.quantity += 1;
      existing.adults = Math.max(existing.adults, room.adults);
      existing.children = Math.max(existing.children, room.children);
    } else {
      grouped.set(roomTypeId, {
        roomTypeId,
        quantity: 1,
        adults: room.adults,
        children: room.children,
      });
    }
  }
  return [...grouped.values()];
}

export interface MutationAttempt<TPayload> {
  key: string;
  payload: TPayload;
}

/**
 * Reuse the same Idempotency-Key when retrying an uncertain outcome or repeating
 * an identical payload; allocate a fresh key when payload details change.
 */
export function prepareAmendmentAttempt<TPayload>(
  previous: MutationAttempt<TPayload> | null,
  payload: TPayload,
  uncertain: boolean,
  createKey: () => string,
): MutationAttempt<TPayload> {
  if (previous && (uncertain || JSON.stringify(previous.payload) === JSON.stringify(payload))) {
    return previous;
  }
  return { key: createKey(), payload: structuredClone(payload) };
}
