import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reservationsApi } from '../../../api/reservations.api.ts';
import { roomsApi } from '../../../api/rooms.api.ts';
import { staysApi } from '../../../api/stays.api.ts';
import type { ReservationSummaryItem } from '../../../types/reservations.types.ts';
import type { RoomItem } from '../../../types/rooms.types.ts';
import type { StayDetailItem, StayStatus } from '../../../types/stays.types.ts';
import { sortArrivalReservations } from '../../../utils/arrivalSort.ts';
import { formatStayTimestamp, type StayRow } from '../stays.constants.ts';

export interface StaysListParams {
  scheduledCheckOutDate?: string;
  page: number;
  pageSize: number;
  statusFilter?: StayStatus;
  searchTerm: string;
}

export function useStaysList({
  scheduledCheckOutDate,
  page,
  pageSize,
  statusFilter,
  searchTerm,
}: StaysListParams) {
  const query = useQuery({
    queryKey: [
      'stays',
      'list',
      scheduledCheckOutDate,
      page,
      pageSize,
      statusFilter,
      searchTerm,
    ],
    queryFn: ({ signal }) =>
      staysApi.getAll(
        {
          page,
          limit: pageSize,
          status: statusFilter,
          scheduledCheckOutDate,
          search: searchTerm || undefined,
          includeStatusCounts: true,
          sortBy: 'actualCheckinAt',
          sortOrder: 'desc',
        },
        signal,
      ),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === scheduledCheckOutDate
        ? previous
        : undefined,
  });

  const stayRows = useMemo<StayRow[]>(
    () =>
      (query.data?.data.items ?? []).map((stay) => {
        const checkin = formatStayTimestamp(stay.actualCheckinAt);
        const checkout = stay.actualCheckoutAt
          ? formatStayTimestamp(stay.actualCheckoutAt)
          : null;
        return {
          ...stay,
          checkinText: checkin.text,
          checkinWeekday: checkin.weekday,
          checkoutText: checkout?.text ?? '',
          checkoutWeekday: checkout?.weekday ?? '',
        };
      }),
    [query.data],
  );

  const stats = useMemo(
    () => ({
      total: query.data?.data.pagination.total ?? 0,
      inHouse: query.data?.data.statusCounts?.CHECKED_IN ?? 0,
      checkedOut: query.data?.data.statusCounts?.CHECKED_OUT ?? 0,
    }),
    [query.data],
  );

  const lastPage = Math.max(1, query.data?.data.pagination.totalPages ?? 1);

  return {
    stayRows,
    stats,
    lastPage,
    hasData: Boolean(query.data),
    isLoading: query.isFetching,
    isError: query.isError,
    isPlaceholderData: query.isPlaceholderData,
    refetch: query.refetch,
  };
}

export function useStayDetail(stayId: string | null) {
  const query = useQuery({
    queryKey: ['stayDetail', stayId],
    queryFn: ({ signal }) =>
      stayId ? staysApi.getById(stayId, signal) : null,
    enabled: Boolean(stayId),
  });

  const detail: StayDetailItem | null = query.data?.data ?? null;
  return {
    detail,
    isError: query.isError,
  };
}

export function useRoomsLookupForStays(enabled: boolean): RoomItem[] {
  const { data: allRoomsList = [] } = useQuery({
    queryKey: ['rooms', 'lookup'],
    queryFn: ({ signal }) => roomsApi.getLookup(signal),
    enabled,
  });
  return allRoomsList;
}

export function useArrivalReservations(enabled: boolean, hotelDate?: string) {
  const query = useQuery({
    queryKey: ['arrivalReservations'],
    queryFn: async ({ signal }) =>
      (
        await Promise.all([
          reservationsApi.getLookup(
            { status: 'CONFIRMED', sortBy: 'checkInDate', sortOrder: 'asc' },
            signal,
          ),
          reservationsApi.getLookup(
            {
              status: 'PARTIALLY_CHECKED_IN',
              sortBy: 'checkInDate',
              sortOrder: 'asc',
            },
            signal,
          ),
        ])
      ).flat(),
    enabled,
  });

  const arrivalReservations: ReservationSummaryItem[] = useMemo(
    () => sortArrivalReservations(query.data || [], hotelDate),
    [query.data, hotelDate],
  );

  return {
    arrivalReservations,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
