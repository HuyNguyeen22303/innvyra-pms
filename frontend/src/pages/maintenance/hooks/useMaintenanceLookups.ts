import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { maintenanceApi } from '../../../api/maintenance.api.ts';
import { roomsApi, roomTypesApi } from '../../../api/rooms.api.ts';
import type { MaintenanceTicketItem } from '../../../types/operations.types.ts';

export interface RoomSelectOption {
  value: string;
  label: string;
}

export function useMaintenanceRoomOptions(enabled: boolean): RoomSelectOption[] {
  const { data: roomList = [] } = useQuery({
    queryKey: ['rooms', 'lookup'],
    queryFn: ({ signal }) => roomsApi.getLookup(signal),
    enabled,
    staleTime: 30000,
  });

  const { data: roomTypesList = [] } = useQuery({
    queryKey: ['roomTypes', 'lookup'],
    queryFn: ({ signal }) => roomTypesApi.getLookup(signal),
    enabled,
    staleTime: 60000,
  });

  return useMemo(() => {
    const roomTypeNames = new Map<string, string>(
      roomTypesList.map((rt) => [String(rt.id), rt.name]),
    );
    return roomList.map((room) => {
      const roomTypeName =
        roomTypeNames.get(String(room.roomTypeId)) ?? `Hạng #${room.roomTypeId}`;
      return {
        value: String(room.id),
        label: `Phòng #${room.roomNumber} (Tầng ${room.floorNumber} - ${roomTypeName}) [${room.physicalStatus}]`,
      };
    });
  }, [roomList, roomTypesList]);
}

export function useLinkableTickets(enabled: boolean): MaintenanceTicketItem[] {
  const { data } = useQuery({
    queryKey: ['maintenance-ticket-options'],
    queryFn: async () => {
      const statuses = ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] as const;
      const groups = await Promise.all(
        statuses.map((status) => maintenanceApi.getAllTickets({ status })),
      );
      return groups.flat();
    },
    enabled,
    staleTime: 10000,
  });

  return useMemo(() => (Array.isArray(data) ? data : []), [data]);
}
