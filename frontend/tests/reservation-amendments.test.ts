import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canMarkNoShow,
  groupReservationRooms,
  minExtendCheckOutDate,
  prepareAmendmentAttempt,
} from '../src/utils/reservationAmendments.ts';

test('canMarkNoShow enforces arrival date <= hotelDate', () => {
  assert.equal(canMarkNoShow('2026-12-06', '2026-12-06'), true);
  assert.equal(canMarkNoShow('2026-12-05T00:00:00.000Z', '2026-12-06'), true);
  assert.equal(canMarkNoShow('2026-12-07', '2026-12-06'), false);
  assert.equal(canMarkNoShow('2026-12-07', undefined), true);
});

test('minExtendCheckOutDate handles normal and overstay reservations across month/year boundaries', () => {
  assert.equal(minExtendCheckOutDate('2026-12-08', '2026-12-06'), '2026-12-09');
  assert.equal(minExtendCheckOutDate('2026-12-06', '2026-12-06'), '2026-12-07');
  assert.equal(minExtendCheckOutDate('2026-12-04', '2026-12-06'), '2026-12-07');
  assert.equal(minExtendCheckOutDate('2026-12-31', '2026-12-31'), '2027-01-01');
});

test('groupReservationRooms collapses rooms by roomTypeId preserving order', () => {
  const grouped = groupReservationRooms([
    {
      id: '1',
      roomType: { id: '2', code: 'DLX', name: 'Deluxe' },
      roomId: null,
      stay: null,
      adults: 2,
      children: 0,
      nights: [],
    },
    {
      id: '2',
      roomType: { id: '2', code: 'DLX', name: 'Deluxe' },
      roomId: null,
      stay: null,
      adults: 2,
      children: 1,
      nights: [],
    },
    {
      id: '3',
      roomType: { id: '5', code: 'STE', name: 'Suite' },
      roomId: null,
      stay: null,
      adults: 3,
      children: 2,
      nights: [],
    },
  ]);

  assert.deepEqual(grouped, [
    { roomTypeId: '2', quantity: 2, adults: 2, children: 1 },
    { roomTypeId: '5', quantity: 1, adults: 3, children: 2 },
  ]);
});

test('prepareAmendmentAttempt reuses key on uncertain retry or identical payload and rotates on change', () => {
  const payload = { newCheckOutDate: '2026-12-10', reason: 'Extend' };
  const first = prepareAmendmentAttempt(null, payload, false, () => 'key-1');
  assert.equal(first.key, 'key-1');
  assert.equal(prepareAmendmentAttempt(first, { ...payload }, false, () => 'key-2'), first);
  assert.equal(
    prepareAmendmentAttempt(first, { ...payload, newCheckOutDate: '2026-12-11' }, true, () => 'key-2'),
    first,
  );
  const changed = prepareAmendmentAttempt(
    first,
    { ...payload, newCheckOutDate: '2026-12-11' },
    false,
    () => 'key-3',
  );
  assert.equal(changed.key, 'key-3');
});
