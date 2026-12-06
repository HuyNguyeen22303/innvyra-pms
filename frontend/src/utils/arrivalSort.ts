import type { ReservationSummaryItem } from '../types/reservations.types.ts';

type SortableArrival = Pick<
  ReservationSummaryItem,
  'id' | 'checkInDate' | 'status' | 'createdAt'
>;

const MS_PER_DAY = 86_400_000;

/** Extract the hotel-local YYYY-MM-DD key from a reservation check-in date string. */
export function arrivalDateKey(checkInDate: string): string {
  return checkInDate.slice(0, 10);
}

function parseUtcDayMs(dateOnly: string): number {
  const [year = 0, month = 1, day = 1] = arrivalDateKey(dateOnly).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * Signed whole-day difference between `checkInDate` and `hotelDate` (`0` = today,
 * positive = upcoming, negative = overdue).
 */
export function arrivalDayDiff(checkInDate: string, hotelDate: string): number {
  return Math.round((parseUtcDayMs(checkInDate) - parseUtcDayMs(hotelDate)) / MS_PER_DAY);
}

function statusRank(status: ReservationSummaryItem['status']): number {
  return status === 'PARTIALLY_CHECKED_IN' ? 0 : 1;
}

function arrivalBucket(dateKey: string, hotelDate: string): number {
  if (dateKey === hotelDate) return 0;
  if (dateKey > hotelDate) return 1;
  return 2;
}

function tieBreakArrivals(a: SortableArrival, b: SortableArrival): number {
  return (
    statusRank(a.status) - statusRank(b.status) ||
    b.createdAt.localeCompare(a.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Sort pending arrival reservations for the Check-in desk:
 * 1. Today's arrivals (`checkInDate === hotelDate`), partial check-ins first, then `createdAt DESC`.
 * 2. Upcoming arrivals (`checkInDate > hotelDate`), nearest `checkInDate ASC`, then `createdAt DESC`.
 * 3. Overdue arrivals (`checkInDate < hotelDate`), most recently overdue `checkInDate DESC`, then `createdAt DESC`.
 * When `hotelDate` is unavailable, falls back to `checkInDate ASC` with the same tie-breakers.
 */
export function sortArrivalReservations<T extends SortableArrival>(
  items: readonly T[],
  hotelDate?: string,
): T[] {
  return [...items].sort((a, b) => {
    const dateA = arrivalDateKey(a.checkInDate);
    const dateB = arrivalDateKey(b.checkInDate);

    if (!hotelDate) {
      return dateA.localeCompare(dateB) || tieBreakArrivals(a, b);
    }

    const bucketA = arrivalBucket(dateA, hotelDate);
    const bucketB = arrivalBucket(dateB, hotelDate);
    if (bucketA !== bucketB) return bucketA - bucketB;

    if (bucketA === 1) {
      const dateDiff = dateA.localeCompare(dateB);
      if (dateDiff !== 0) return dateDiff;
    } else if (bucketA === 2) {
      const dateDiff = dateB.localeCompare(dateA);
      if (dateDiff !== 0) return dateDiff;
    }

    return tieBreakArrivals(a, b);
  });
}
