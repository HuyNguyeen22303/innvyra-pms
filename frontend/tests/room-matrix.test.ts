import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MaintenanceBlockItem } from '../src/types/operations.types.ts';
import type { RoomItem } from '../src/types/rooms.types.ts';
import type { StaySummaryItem } from '../src/types/stays.types.ts';
import {
  filterMatrixRooms,
  getRoomMatrixCellStatus,
  groupBlocksByRoom,
  type RoomStayEntry,
} from '../src/utils/roomMatrix.ts';

function makeRoom(overrides: Partial<RoomItem> = {}): RoomItem {
  return {
    id: '101',
    roomNumber: '101',
    floorNumber: 1,
    roomTypeId: 'rt-1',
    physicalStatus: 'ACTIVE',
    housekeepingStatus: 'READY',
    occupancyStatus: 'VACANT',
    isActive: true,
    ...overrides,
  };
}

function makeBlock(
  overrides: Partial<MaintenanceBlockItem> = {},
): MaintenanceBlockItem {
  return {
    id: 'blk-1',
    roomId: '101',
    status: 'SCHEDULED',
    startDate: '2026-06-12',
    endDate: '2026-06-14',
    reason: 'Thay điều hòa',
    createdAt: '2026-06-10T00:00:00Z',
    ...overrides,
  };
}

function makeStay(overrides: Partial<StaySummaryItem> = {}): StaySummaryItem {
  return {
    stayId: 'stay-1',
    reservationId: 'res-1',
    confirmationCode: 'RES001',
    status: 'CHECKED_IN',
    checkInDate: '2026-06-10',
    checkOutDate: '2026-06-16',
    actualCheckinAt: '2026-06-10T07:00:00Z',
    room: { id: '101', roomNumber: '101', floorNumber: 1 },
    roomType: { id: 'rt-1', code: 'DLX', name: 'Deluxe' },
    bookerGuest: { id: 'g-1', fullName: 'Nguyễn Văn A' },
    ...overrides,
  };
}

test('maintenance block takes priority over stay and follows date range rules', () => {
  const room = makeRoom();
  const scheduled = makeBlock({
    startDate: '2026-06-12',
    endDate: '2026-06-14',
    status: 'SCHEDULED',
  });
  const roomBlocks = groupBlocksByRoom([scheduled]);
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay: makeStay(), date: '2026-06-10', checkOutDate: '2026-06-16' }],
  ]);

  const onStart = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-06-12',
    today: '2026-06-10',
    roomBlocks,
    roomStays,
  });
  assert.equal(onStart.type, 'BLOCK');
  assert.equal(onStart.block?.id, 'blk-1');

  // endDate is exclusive for future SCHEDULED blocks -> falls back to active stay
  const onEnd = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-06-14',
    today: '2026-06-10',
    roomBlocks,
    roomStays,
  });
  assert.equal(onEnd.type, 'STAY');
  assert.equal(onEnd.code, 'RES001');

  // ACTIVE block continues past endDate until released
  const activeBlocks = groupBlocksByRoom([
    makeBlock({ status: 'ACTIVE', startDate: '2026-06-10', endDate: '2026-06-11' }),
  ]);
  const pastEndActive = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-06-15',
    today: '2026-06-10',
    roomBlocks: activeBlocks,
    roomStays,
  });
  assert.equal(pastEndActive.type, 'BLOCK');
});

test('stay only applies on or after checkin date and today falls back to room snapshot', () => {
  const room = makeRoom({ housekeepingStatus: 'DIRTY' });
  const roomBlocks = new Map<string, MaintenanceBlockItem[]>();
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay: makeStay(), date: '2026-06-11' }],
  ]);

  const beforeStayToday = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-06-10',
    today: '2026-06-10',
    roomBlocks,
    roomStays,
  });
  assert.equal(beforeStayToday.type, 'ROOM_SNAPSHOT');
  assert.equal(beforeStayToday.label, 'Chờ dọn');

  const futureVacant = getRoomMatrixCellStatus({
    room: makeRoom({ id: '102' }),
    dateStr: '2026-06-12',
    today: '2026-06-10',
    roomBlocks,
    roomStays,
  });
  assert.equal(futureVacant.type, 'VACANT');

  const maintenanceToday = getRoomMatrixCellStatus({
    room: makeRoom({ id: '103', physicalStatus: 'MAINTENANCE' }),
    dateStr: '2026-06-10',
    today: '2026-06-10',
    roomBlocks,
    roomStays,
  });
  assert.equal(maintenanceToday.type, 'ROOM_SNAPSHOT');
  assert.equal(maintenanceToday.label, 'Phòng bảo trì');
});

test('filterMatrixRooms filters by floor, roomType, and operational status', () => {
  const rooms = [
    makeRoom({ id: '1', floorNumber: 1, roomTypeId: 'rt-1', housekeepingStatus: 'READY' }),
    makeRoom({ id: '2', floorNumber: 2, roomTypeId: 'rt-2', housekeepingStatus: 'DIRTY' }),
    makeRoom({
      id: '3',
      floorNumber: 2,
      roomTypeId: 'rt-1',
      housekeepingStatus: 'READY',
      physicalStatus: 'MAINTENANCE',
    }),
  ];

  assert.deepEqual(
    filterMatrixRooms(rooms, {
      floorFilter: 2,
      roomTypeFilter: 'ALL',
      statusFilter: 'ALL',
    }).map((r) => r.id),
    ['2', '3'],
  );

  assert.deepEqual(
    filterMatrixRooms(rooms, {
      floorFilter: 'ALL',
      roomTypeFilter: 'rt-1',
      statusFilter: 'MAINTENANCE',
    }).map((r) => r.id),
    ['3'],
  );

  assert.deepEqual(
    filterMatrixRooms(rooms, {
      floorFilter: 'ALL',
      roomTypeFilter: 'ALL',
      statusFilter: 'DIRTY',
    }).map((r) => r.id),
    ['2'],
  );
});

test('in-house stay uses half-open [checkInDate, checkOutDate) range and does not bleed into future dates', () => {
  const room = makeRoom();
  const roomBlocks = new Map<string, MaintenanceBlockItem[]>();
  const stay = makeStay({
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-20',
    actualCheckinAt: '2026-12-19T07:00:00Z',
  });
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay, date: '2026-12-19', checkOutDate: '2026-12-20' }],
  ]);

  const checkinNight = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-19',
    today: '2026-12-19',
    roomBlocks,
    roomStays,
  });
  assert.equal(checkinNight.type, 'STAY');
  assert.equal(checkinNight.stayPhase, 'IN_HOUSE');

  for (const dateStr of [
    '2026-12-20',
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
  ]) {
    const cell = getRoomMatrixCellStatus({
      room,
      dateStr,
      today: '2026-12-19',
      roomBlocks,
      roomStays,
    });
    assert.equal(cell.type, 'VACANT');
  }
});

test('stay on checkout day shows DUE_OUT only on today and leaves future dates vacant', () => {
  const room = makeRoom();
  const roomBlocks = new Map<string, MaintenanceBlockItem[]>();
  const stay = makeStay({
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-20',
    actualCheckinAt: '2026-12-19T07:00:00Z',
  });
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay, date: '2026-12-19', checkOutDate: '2026-12-20' }],
  ]);

  const night = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-19',
    today: '2026-12-20',
    roomBlocks,
    roomStays,
  });
  assert.equal(night.type, 'STAY');
  assert.equal(night.stayPhase, 'IN_HOUSE');

  const dueOut = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-20',
    today: '2026-12-20',
    roomBlocks,
    roomStays,
  });
  assert.equal(dueOut.type, 'STAY');
  assert.equal(dueOut.stayPhase, 'DUE_OUT');
  assert.equal(dueOut.note, 'Chờ check-out');

  const tomorrow = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-21',
    today: '2026-12-20',
    roomBlocks,
    roomStays,
  });
  assert.equal(tomorrow.type, 'VACANT');
});

test('overdue stay highlights OVERDUE from checkOutDate through today without bleeding past today', () => {
  const room = makeRoom();
  const roomBlocks = new Map<string, MaintenanceBlockItem[]>();
  const stay = makeStay({
    checkInDate: '2026-12-19',
    checkOutDate: '2026-12-20',
    actualCheckinAt: '2026-12-19T07:00:00Z',
  });
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay, date: '2026-12-19', checkOutDate: '2026-12-20' }],
  ]);

  const night = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-19',
    today: '2026-12-22',
    roomBlocks,
    roomStays,
  });
  assert.equal(night.type, 'STAY');
  assert.equal(night.stayPhase, 'IN_HOUSE');

  for (const dateStr of ['2026-12-20', '2026-12-21', '2026-12-22']) {
    const overdue = getRoomMatrixCellStatus({
      room,
      dateStr,
      today: '2026-12-22',
      roomBlocks,
      roomStays,
    });
    assert.equal(overdue.type, 'STAY');
    assert.equal(overdue.stayPhase, 'OVERDUE');
    assert.equal(overdue.note, 'Quá hạn trả phòng');
  }

  const afterToday = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-23',
    today: '2026-12-22',
    roomBlocks,
    roomStays,
  });
  assert.equal(afterToday.type, 'VACANT');
});

test('stay without checkOutDate falls back to marking dates on or after checkin as IN_HOUSE', () => {
  const room = makeRoom();
  const roomBlocks = new Map<string, MaintenanceBlockItem[]>();
  const stay = makeStay({
    checkInDate: undefined,
    checkOutDate: undefined,
    actualCheckinAt: '2026-12-19T07:00:00Z',
  });
  const roomStays = new Map<string, RoomStayEntry>([
    ['101', { stay, date: '2026-12-19' }],
  ]);

  const future = getRoomMatrixCellStatus({
    room,
    dateStr: '2026-12-25',
    today: '2026-12-19',
    roomBlocks,
    roomStays,
  });
  assert.equal(future.type, 'STAY');
  assert.equal(future.stayPhase, 'IN_HOUSE');
});
