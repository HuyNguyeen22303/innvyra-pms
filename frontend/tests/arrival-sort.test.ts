import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReservationStatus } from '../src/types/reservations.types.ts';
import { arrivalDayDiff, sortArrivalReservations } from '../src/utils/arrivalSort.ts';

interface TestArrival {
  id: string;
  checkInDate: string;
  status: ReservationStatus;
  createdAt: string;
}

const item = (
  id: string,
  checkInDate: string,
  createdAt: string,
  status: ReservationStatus = 'CONFIRMED',
): TestArrival => ({
  id,
  checkInDate,
  status,
  createdAt,
});

test('sorts today first, upcoming nearest-first, and overdue most-recent-first (Option A)', () => {
  const hotelDate = '2026-12-06';
  const input: TestArrival[] = [
    item('overdue-older', '2026-12-01T00:00:00.000Z', '2026-11-30T10:00:00.000Z'),
    item('overdue-newer-day', '2026-12-04T00:00:00.000Z', '2026-12-02T09:00:00.000Z'),
    item('future-20-12', '2026-12-20T00:00:00.000Z', '2026-12-06T08:00:00.000Z'),
    item('future-12-12', '2026-12-12T00:00:00.000Z', '2026-12-05T10:00:00.000Z'),
    item('future-08-12-older', '2026-12-08T00:00:00.000Z', '2026-12-04T08:00:00.000Z'),
    item('future-08-12-newer', '2026-12-08T00:00:00.000Z', '2026-12-06T07:00:00.000Z'),
    item('future-08-12-partial', '2026-12-08T00:00:00.000Z', '2026-12-03T07:00:00.000Z', 'PARTIALLY_CHECKED_IN'),
    item('today-confirmed-older', '2026-12-06T00:00:00.000Z', '2026-12-04T09:00:00.000Z'),
    item('today-confirmed-newer', '2026-12-06T00:00:00.000Z', '2026-12-06T06:00:00.000Z'),
    item('today-partial-older', '2026-12-06T00:00:00.000Z', '2026-12-05T08:00:00.000Z', 'PARTIALLY_CHECKED_IN'),
    item('today-partial-newer', '2026-12-06T00:00:00.000Z', '2026-12-06T05:00:00.000Z', 'PARTIALLY_CHECKED_IN'),
    item('overdue-same-day-partial', '2026-12-01T00:00:00.000Z', '2026-11-29T10:00:00.000Z', 'PARTIALLY_CHECKED_IN'),
  ];

  const sorted = sortArrivalReservations(input, hotelDate);

  assert.deepEqual(
    sorted.map((r) => r.id),
    [
      'today-partial-newer',
      'today-partial-older',
      'today-confirmed-newer',
      'today-confirmed-older',
      'future-08-12-partial',
      'future-08-12-newer',
      'future-08-12-older',
      'future-12-12',
      'future-20-12',
      'overdue-newer-day',
      'overdue-same-day-partial',
      'overdue-older',
    ],
  );
});

test('does not mutate the input array', () => {
  const input = [
    item('2', '2026-12-10', '2026-12-05T00:00:00.000Z'),
    item('1', '2026-12-06', '2026-12-05T00:00:00.000Z'),
  ];
  const snapshot = input.map((r) => r.id);

  const sorted = sortArrivalReservations(input, '2026-12-06');

  assert.deepEqual(
    input.map((r) => r.id),
    snapshot,
  );
  assert.deepEqual(
    sorted.map((r) => r.id),
    ['1', '2'],
  );
});

test('falls back to checkInDate ASC when hotelDate is undefined', () => {
  const input = [
    item('far', '2026-12-20T00:00:00.000Z', '2026-12-06T09:00:00.000Z'),
    item('near-older', '2026-12-08T00:00:00.000Z', '2026-12-04T09:00:00.000Z'),
    item('near-newer', '2026-12-08T00:00:00.000Z', '2026-12-05T09:00:00.000Z'),
    item('near-partial', '2026-12-08T00:00:00.000Z', '2026-12-03T09:00:00.000Z', 'PARTIALLY_CHECKED_IN'),
    item('past', '2026-12-01T00:00:00.000Z', '2026-12-01T09:00:00.000Z'),
  ];

  const sorted = sortArrivalReservations(input, undefined);

  assert.deepEqual(
    sorted.map((r) => r.id),
    ['past', 'near-partial', 'near-newer', 'near-older', 'far'],
  );
});

test('arrivalDayDiff handles today, upcoming, overdue, and ISO timestamps', () => {
  const hotelDate = '2026-12-06';

  assert.equal(arrivalDayDiff('2026-12-06', hotelDate), 0);
  assert.equal(arrivalDayDiff('2026-12-06T14:30:00.000Z', hotelDate), 0);
  assert.equal(arrivalDayDiff('2026-12-08T00:00:00.000Z', hotelDate), 2);
  assert.equal(arrivalDayDiff('2026-12-20T00:00:00.000Z', hotelDate), 14);
  assert.equal(arrivalDayDiff('2026-12-01T00:00:00.000Z', hotelDate), -5);
});
