import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { roomsApi, roomTypesApi } from '../../../api/rooms.api.ts';

export function useRoomTypesLookup(enabled: boolean) {
  const { data: roomTypes = [] } = useQuery({
    queryKey: ['roomTypes', 'lookup'],
    queryFn: ({ signal }) => roomTypesApi.getLookup(signal),
    enabled,
  });
  return roomTypes;
}

export function usePhysicalRoomNumberLookup(enabled: boolean) {
  const { data: allRoomsList = [] } = useQuery({
    queryKey: ['rooms', 'lookup'],
    queryFn: ({ signal }) => roomsApi.getLookup(signal),
    enabled,
    staleTime: 60000,
  });

  const roomNumberMap = useMemo(
    () => new Map<string, string>(allRoomsList.map((r) => [String(r.id), r.roomNumber])),
    [allRoomsList],
  );

  return useCallback(
    (roomId: string | null | undefined): string => {
      if (!roomId) return '';
      return roomNumberMap.get(String(roomId)) ?? roomId;
    },
    [roomNumberMap],
  );
}
