import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildRoomSchedulePoints,
  computeRoomScheduleScale,
} from '../src/utils/roomSchedule.ts';

test('buildRoomSchedulePoints formats shortDate, fullDate and labels todayDate as Hôm nay', () => {
  const points = buildRoomSchedulePoints(
    [
      { date: '2026-12-06', expectedArrivals: 3, expectedDepartures: 1 },
      { date: '2026-12-07T00:00:00.000Z', expectedArrivals: 2, expectedDepartures: 0 },
      { date: '2026-12-08', expectedArrivals: 0, expectedDepartures: 4 },
    ],
    '2026-12-06',
  );

  assert.deepEqual(points, [
    {
      date: '2026-12-06',
      shortDate: '06/12',
      fullDate: '06/12/2026',
      axisLabel: 'Hôm nay',
      isToday: true,
      expectedArrivals: 3,
      expectedDepartures: 1,
    },
    {
      date: '2026-12-07T00:00:00.000Z',
      shortDate: '07/12',
      fullDate: '07/12/2026',
      axisLabel: '07/12',
      isToday: false,
      expectedArrivals: 2,
      expectedDepartures: 0,
    },
    {
      date: '2026-12-08',
      shortDate: '08/12',
      fullDate: '08/12/2026',
      axisLabel: '08/12',
      isToday: false,
      expectedArrivals: 0,
      expectedDepartures: 4,
    },
  ]);
});

test('computeRoomScheduleScale returns [0, 1, 2, 3, 4] for empty or small counts', () => {
  assert.deepEqual(computeRoomScheduleScale([]), { maxValue: 4, ticks: [0, 1, 2, 3, 4] });
  assert.deepEqual(
    computeRoomScheduleScale([
      { expectedArrivals: 0, expectedDepartures: 0 },
      { expectedArrivals: 4, expectedDepartures: 2 },
    ]),
    { maxValue: 4, ticks: [0, 1, 2, 3, 4] },
  );
});

test('computeRoomScheduleScale produces 5 evenly spaced integer ticks above rawMax', () => {
  const scale = computeRoomScheduleScale([
    { expectedArrivals: 15, expectedDepartures: 6 },
    { expectedArrivals: 3, expectedDepartures: 9 },
  ]);

  assert.equal(scale.ticks.length, 5);
  assert.equal(scale.ticks[0], 0);
  assert.equal(scale.maxValue, 20);
  assert.deepEqual(scale.ticks, [0, 5, 10, 15, 20]);
});
