import type { MaintenanceBlockItem } from '../types/operations.types.ts';
import type { RoomItem } from '../types/rooms.types.ts';
import type { StaySummaryItem } from '../types/stays.types.ts';

export interface RoomStayEntry {
  stay: StaySummaryItem;
  date: string;
}

export interface MatrixCellStatus {
  type: 'BLOCK' | 'STAY' | 'ROOM_SNAPSHOT' | 'VACANT';
  label: string;
  code?: string;
  color: string;
  bgColor: string;
  borderColor: string;
  stay?: StaySummaryItem;
  block?: MaintenanceBlockItem;
}

export interface MatrixRoomFilters {
  floorFilter: number | 'ALL';
  roomTypeFilter: string | 'ALL';
  statusFilter: string | 'ALL';
}

export function groupBlocksByRoom(
  blocks: MaintenanceBlockItem[],
): Map<string, MaintenanceBlockItem[]> {
  const byRoom = new Map<string, MaintenanceBlockItem[]>();
  for (const block of blocks) {
    const existing = byRoom.get(block.roomId) ?? [];
    existing.push(block);
    byRoom.set(block.roomId, existing);
  }
  return byRoom;
}

export function filterMatrixRooms(
  rooms: RoomItem[],
  { floorFilter, roomTypeFilter, statusFilter }: MatrixRoomFilters,
): RoomItem[] {
  return rooms.filter((room) => {
    if (floorFilter !== 'ALL' && room.floorNumber !== floorFilter) {
      return false;
    }
    if (
      roomTypeFilter !== 'ALL' &&
      String(room.roomTypeId) !== String(roomTypeFilter)
    ) {
      return false;
    }
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'READY' && room.housekeepingStatus !== 'READY') {
        return false;
      }
      if (statusFilter === 'DIRTY' && room.housekeepingStatus !== 'DIRTY') {
        return false;
      }
      if (
        statusFilter === 'MAINTENANCE' &&
        room.physicalStatus !== 'MAINTENANCE'
      ) {
        return false;
      }
    }
    return true;
  });
}

export function getRoomMatrixCellStatus(params: {
  room: RoomItem;
  dateStr: string;
  today: string;
  roomBlocks: Map<string, MaintenanceBlockItem[]>;
  roomStays: Map<string, RoomStayEntry>;
}): MatrixCellStatus {
  const { room, dateStr, today, roomBlocks, roomStays } = params;
  const isToday = dateStr === today;

  // 1. Check Maintenance Block: [startDate, endDate) or active/overdue block
  const block = roomBlocks
    .get(room.id)
    ?.find(
      (b) =>
        dateStr >= b.startDate &&
        (dateStr < b.endDate || b.status === 'ACTIVE' || b.startDate <= today),
    );

  if (block) {
    return {
      type: 'BLOCK',
      label: 'Khóa bảo trì',
      color: '#ff4d4f',
      bgColor: '#fff1f0',
      borderColor: '#ffa39e',
      block,
    };
  }

  // 2. Check Active In-House Stay (for dates >= checkin date)
  const active = roomStays.get(room.id);
  const stay = active && dateStr >= active.date ? active.stay : undefined;

  if (stay) {
    return {
      type: 'STAY',
      label: stay.bookerGuest?.fullName || 'Đang lưu trú',
      code: stay.confirmationCode,
      color: '#1b4d3e',
      bgColor: '#e6f7ef',
      borderColor: '#95de64',
      stay,
    };
  }

  // 3. For Today: show room's current housekeeping / physical snapshot
  if (isToday) {
    if (room.physicalStatus === 'MAINTENANCE') {
      return {
        type: 'ROOM_SNAPSHOT',
        label: 'Phòng bảo trì',
        color: '#d46b08',
        bgColor: '#fff7e6',
        borderColor: '#ffd591',
      };
    }
    if (room.housekeepingStatus === 'READY') {
      return {
        type: 'ROOM_SNAPSHOT',
        label: 'Sẵn sàng',
        color: '#389e0d',
        bgColor: '#f6ffed',
        borderColor: '#b7eb8f',
      };
    }
    if (room.housekeepingStatus === 'DIRTY') {
      return {
        type: 'ROOM_SNAPSHOT',
        label: 'Chờ dọn',
        color: '#cf1322',
        bgColor: '#fff1f0',
        borderColor: '#ffa39e',
      };
    }
    if (room.housekeepingStatus === 'CLEANING') {
      return {
        type: 'ROOM_SNAPSHOT',
        label: 'Đang dọn dẹp',
        color: '#096dd9',
        bgColor: '#e6f7ff',
        borderColor: '#91d5ff',
      };
    }
    return {
      type: 'ROOM_SNAPSHOT',
      label: 'Chờ kiểm tra',
      color: '#722ed1',
      bgColor: '#f9f0ff',
      borderColor: '#d3adf7',
    };
  }

  // 4. Default: No stay/block recorded for this date
  return {
    type: 'VACANT',
    label: 'Trống / Chưa có booking',
    color: '#64748b',
    bgColor: '#ffffff',
    borderColor: '#e2e8f0',
  };
}
