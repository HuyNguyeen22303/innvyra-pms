import { useCallback, useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { billingApi } from '../../../api/billing.api.ts';
import { reservationsApi } from '../../../api/reservations.api.ts';
import { roomsApi } from '../../../api/rooms.api.ts';
import type {
  FolioDetailItem,
  FolioItemRecord,
  FolioSummary,
  PaymentRecord,
} from '../../../types/billing.types.ts';
import type {
  ReservationStatus,
  ReservationSummaryItem,
} from '../../../types/reservations.types.ts';
import { getApiErrorCode, getApiErrorStatus } from '../../../utils/apiError.ts';

export type FolioListStatus =
  | FolioSummary
  | { status: 'UNKNOWN' | 'LOADING' | 'NOT_OPENED' };

export const FOLIO_RESERVATION_STATUS_OPTIONS: Array<{
  value: ReservationStatus | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'CHECKED_IN', label: 'Đang lưu trú' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'CHECKED_OUT', label: 'Đã trả phòng' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

/**
 * Reservation codes are generated as `INN-<hex>` or seeded as `RES-...`.
 * A guest name is not code-shaped, so the single Folio search box can route
 * the keyword to the right API parameter (Backend ANDs `search` and `guestSearch`).
 */
export function looksLikeReservationCode(keyword: string): boolean {
  return (
    /^(?:INN|RES)-/i.test(keyword) || /^[A-Z0-9_-]*\d[A-Z0-9_-]*$/i.test(keyword)
  );
}

export function useFolioByIdResolver(
  folioIdParam: string | null,
  reservationIdParam: string | null,
) {
  return useQuery({
    queryKey: ['billing-folio-by-id', folioIdParam],
    queryFn: () => billingApi.getFolioById(folioIdParam!),
    enabled: Boolean(folioIdParam) && !reservationIdParam,
    retry: 1,
  });
}

export interface BillingReservationListParams {
  page: number;
  pageSize: number;
  search: string;
  status?: ReservationStatus;
  isAccountant: boolean;
  hotelId?: string;
  summariesEnabled: boolean;
}

export function useBillingReservationList({
  page,
  pageSize,
  search,
  status,
  isAccountant,
  hotelId,
  summariesEnabled,
}: BillingReservationListParams) {
  const reservationsQuery = useQuery({
    queryKey: ['billing-reservations-list', page, pageSize, search, status],
    queryFn: () => {
      const keyword = search.trim();
      const codeSearch =
        !keyword || isAccountant || looksLikeReservationCode(keyword);
      return reservationsApi.getAll({
        page,
        limit: pageSize,
        search: codeSearch ? keyword || undefined : undefined,
        guestSearch: !codeSearch && keyword ? keyword : undefined,
        status: status || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
    },
    placeholderData: keepPreviousData,
  });

  const reservations: ReservationSummaryItem[] = useMemo(
    () => reservationsQuery.data?.data?.items || [],
    [reservationsQuery.data],
  );
  const total = reservationsQuery.data?.data?.pagination?.total || 0;

  const reservationIds = useMemo(
    () => reservations.map(({ id }) => String(id)).sort(),
    [reservations],
  );

  const folioSummariesQuery = useQuery({
    queryKey: ['billing-folio-summaries', hotelId, reservationIds],
    queryFn: ({ signal }) =>
      billingApi.getFolioSummaries(reservationIds, signal),
    enabled:
      summariesEnabled &&
      reservationIds.length > 0 &&
      !reservationsQuery.isPlaceholderData,
    staleTime: 15000,
    retry: false,
  });

  const folioStatusMap = useMemo(() => {
    const summaries = new Map(
      folioSummariesQuery.data?.data.items.map((item) => [
        item.reservationId,
        item,
      ]),
    );
    const map = new Map<string, FolioListStatus>();
    for (const id of reservationIds) {
      if (folioSummariesQuery.isError) map.set(id, { status: 'UNKNOWN' });
      else if (folioSummariesQuery.isSuccess) {
        map.set(id, summaries.get(id) ?? { status: 'NOT_OPENED' });
      } else {
        map.set(id, { status: 'LOADING' });
      }
    }
    return map;
  }, [
    folioSummariesQuery.data,
    folioSummariesQuery.isError,
    folioSummariesQuery.isSuccess,
    reservationIds,
  ]);

  return {
    reservations,
    total,
    isLoading: reservationsQuery.isLoading,
    refetchReservations: reservationsQuery.refetch,
    folioStatusMap,
    isSummariesError: folioSummariesQuery.isError,
    refetchSummaries: folioSummariesQuery.refetch,
  };
}

export function useFolioDetailQueries(
  selectedReservationId: string,
  itemsPage: number,
  paymentsPage: number,
) {
  const hasSelection = Boolean(selectedReservationId);

  const reservationDetailQuery = useQuery({
    queryKey: ['billing-reservation-detail', selectedReservationId],
    queryFn: () => reservationsApi.getById(selectedReservationId),
    enabled: hasSelection,
  });

  const folioQuery = useQuery({
    queryKey: ['billing-folio', selectedReservationId],
    queryFn: () => billingApi.getFolioByReservation(selectedReservationId),
    enabled: hasSelection,
    retry: false,
  });

  const folio: FolioDetailItem | null = folioQuery.data?.data ?? null;
  const isFolioNotFound =
    getApiErrorStatus(folioQuery.error) === 404 ||
    getApiErrorCode(folioQuery.error) === 'FOLIO_NOT_FOUND';

  const folioItemsQuery = useQuery({
    queryKey: ['billing-folio-items', folio?.id, itemsPage],
    queryFn: () =>
      billingApi.getFolioItems(folio!.id, { page: itemsPage, limit: 20 }),
    enabled: Boolean(folio?.id),
  });

  const paymentsQuery = useQuery({
    queryKey: ['billing-folio-payments', folio?.id, paymentsPage],
    queryFn: () =>
      billingApi.getPayments(folio!.id, { page: paymentsPage, limit: 20 }),
    enabled: Boolean(folio?.id),
  });

  const { data: allRoomsList = [] } = useQuery({
    queryKey: ['rooms', 'lookup'],
    queryFn: ({ signal }) => roomsApi.getLookup(signal),
    enabled: hasSelection,
    staleTime: 60000,
  });

  const roomNumberMap = useMemo(
    () =>
      new Map<string, string>(
        allRoomsList.map((room) => [String(room.id), room.roomNumber]),
      ),
    [allRoomsList],
  );

  const getPhysicalRoomNumber = useCallback(
    (roomId: string | null | undefined): string => {
      if (!roomId) return '';
      return roomNumberMap.get(String(roomId)) ?? roomId;
    },
    [roomNumberMap],
  );

  const folioItems: FolioItemRecord[] = folioItemsQuery.data?.data?.items || [];
  const itemsTotal = folioItemsQuery.data?.data?.pagination?.total || 0;
  const paymentList: PaymentRecord[] = paymentsQuery.data?.data?.items || [];
  const paymentsTotal = paymentsQuery.data?.data?.pagination?.total || 0;

  return {
    reservationDetail: reservationDetailQuery.data?.data,
    folio,
    isFolioLoading: folioQuery.isLoading,
    isFolioNotFound,
    refetchFolio: folioQuery.refetch,
    folioItems,
    itemsTotal,
    isItemsLoading: folioItemsQuery.isLoading,
    paymentList,
    paymentsTotal,
    isPaymentsLoading: paymentsQuery.isLoading,
    getPhysicalRoomNumber,
  };
}
