import { useMemo } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import type { Dayjs } from 'dayjs';
import { reservationsApi } from '../../../api/reservations.api.ts';
import type {
  BookingSource,
  ReservationDetailItem,
  ReservationStatus,
  ReservationSummaryItem,
} from '../../../types/reservations.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

export interface ReservationListFilters {
  searchCode: string;
  guestSearch: string;
  isAccountant: boolean;
  statusFilter?: ReservationStatus;
  sourceFilter?: BookingSource;
  dateRangeFilter: [Dayjs | null, Dayjs | null] | null;
}

export interface ReservationKpiStats {
  total: number;
  confirmed: number;
  inHouse: number;
  checkedOut: number;
  cancelled: number;
  noShow: number;
}

export function useReservationsList({
  searchCode,
  guestSearch,
  isAccountant,
  statusFilter,
  sourceFilter,
  dateRangeFilter,
}: ReservationListFilters) {
  const checkInDate = dateRangeFilter?.[0]?.format('YYYY-MM-DD');
  const checkOutDate = dateRangeFilter?.[1]?.format('YYYY-MM-DD');

  const query = useQuery({
    queryKey: [
      'reservations',
      searchCode,
      guestSearch,
      statusFilter,
      sourceFilter,
      checkInDate,
      checkOutDate,
    ],
    queryFn: () =>
      reservationsApi.getAll({
        search: searchCode.trim() || undefined,
        // Backend restricts guestSearch from ACCOUNTANT (returns 403)
        guestSearch:
          !isAccountant && guestSearch.trim() ? guestSearch.trim() : undefined,
        status: statusFilter,
        bookingSource: sourceFilter,
        checkInDate,
        checkOutDate,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
    placeholderData: keepPreviousData,
  });

  const rawData = query.data?.data;
  const reservations: ReservationSummaryItem[] = useMemo(
    () => (Array.isArray(rawData) ? rawData : rawData?.items || []),
    [rawData],
  );

  const stats: ReservationKpiStats = useMemo(() => {
    const total = reservations.length;
    const confirmed = reservations.filter((r) => r.status === 'CONFIRMED').length;
    const inHouse = reservations.filter(
      (r) => r.status === 'CHECKED_IN' || r.status === 'PARTIALLY_CHECKED_IN',
    ).length;
    const checkedOut = reservations.filter(
      (r) => r.status === 'CHECKED_OUT',
    ).length;
    const cancelled = reservations.filter((r) => r.status === 'CANCELLED').length;
    const noShow = reservations.filter((r) => r.status === 'NO_SHOW').length;
    return { total, confirmed, inHouse, checkedOut, cancelled, noShow };
  }, [reservations]);

  return {
    reservations,
    stats,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}

export function useReservationDetail(
  reservationId: string | null,
  open: boolean,
) {
  const query = useQuery({
    queryKey: ['reservationDetail', reservationId],
    queryFn: () =>
      reservationId ? reservationsApi.getById(reservationId) : null,
    enabled: Boolean(reservationId) && open,
  });

  const detail: ReservationDetailItem | null = query.data?.data ?? null;
  return {
    detail,
    isLoading: query.isLoading,
  };
}

interface ReservationLifecycleCallbacks {
  onCancelSuccess?: () => void;
  onNoShowSuccess?: () => void;
}

export function useReservationLifecycleMutations({
  onCancelSuccess,
  onNoShowSuccess,
}: ReservationLifecycleCallbacks) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      reservationsApi.cancel(id, { reason }),
    onSuccess: (_data, variables) => {
      appMessage.success('Đã hủy đơn đặt phòng thành công!');
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      void queryClient.invalidateQueries({
        queryKey: ['reservationDetail', variables.id],
      });
      onCancelSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể hủy đơn đặt phòng. Vui lòng kiểm tra lại.',
        ),
      );
    },
  });

  const noShowMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      reservationsApi.markNoShow(id, { reason }),
    onSuccess: (_data, variables) => {
      appMessage.success(
        'Đã đánh dấu khách không đến (No-show) và giải phóng phòng!',
      );
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      void queryClient.invalidateQueries({
        queryKey: ['reservationDetail', variables.id],
      });
      onNoShowSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể đánh dấu khách không đến. Vui lòng kiểm tra lại.',
        ),
      );
    },
  });

  return {
    cancelMutation,
    noShowMutation,
  };
}
