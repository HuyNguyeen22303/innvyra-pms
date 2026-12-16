import { useCallback, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App as AntdApp, Button, Space } from 'antd';
import type { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { createIdempotencyKey } from '../../../api/billing.api.ts';
import { reservationsApi } from '../../../api/reservations.api.ts';
import type {
  CreateReservationDto,
  RoomAvailabilityItem,
} from '../../../types/reservations.types.ts';
import {
  getApiErrorCode,
  getApiErrorMessage,
  getApiErrorStatus,
} from '../../../utils/apiError.ts';
import {
  prepareBookingAttempt,
  type BookingAttempt,
} from '../../../utils/bookingWorkflow.ts';
import type { QrBookingRequest } from '../reservations.constants.ts';

export function useRoomAvailability(
  dateRange: [Dayjs, Dayjs],
  adults: number,
  children: number,
) {
  const query = useQuery({
    queryKey: [
      'roomAvailability',
      dateRange[0].format('YYYY-MM-DD'),
      dateRange[1].format('YYYY-MM-DD'),
      adults,
      children,
    ],
    queryFn: () =>
      reservationsApi.checkAvailability({
        checkInDate: dateRange[0].format('YYYY-MM-DD'),
        checkOutDate: dateRange[1].format('YYYY-MM-DD'),
        adults,
        children,
      }),
    enabled: false,
  });

  const rawData = query.data?.data;
  const availableRooms: RoomAvailabilityItem[] = useMemo(
    () => (Array.isArray(rawData) ? rawData : []),
    [rawData],
  );

  return {
    availableRooms,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

interface UseCreateReservationOptions {
  onSuccess: (qrRequest: QrBookingRequest | null) => void;
}

export function useCreateReservationMutation({
  onSuccess,
}: UseCreateReservationOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [bookingUncertain, setBookingUncertain] = useState(false);
  const bookingAttempt = useRef<BookingAttempt | null>(null);
  const bookingSubmitting = useRef(false);

  const mutation = useMutation({
    mutationFn: (attempt: BookingAttempt) =>
      reservationsApi.create(attempt.payload, attempt.key),
    onSuccess: (res, attempt) => {
      const qrRequest: QrBookingRequest | null = attempt.qrDeposit
        ? { id: res.data.id, amount: attempt.qrDeposit.amount, autoCreate: true }
        : null;
      const code = res?.data?.confirmationCode || 'Thành công';
      appMessage.success(
        <Space>
          Đặt phòng thành công! Mã xác nhận: {code}
          {res.data.folioId && (
            <Button
              type="link"
              onClick={() => navigate(`/folios?reservationId=${res.data.id}`)}
            >
              Xem folio
            </Button>
          )}
        </Space>,
        8,
      );
      bookingAttempt.current = null;
      setBookingUncertain(false);
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      void queryClient.invalidateQueries({ queryKey: ['roomAvailability'] });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          /^(report|dashboard)/.test(String(queryKey[0])),
      });
      onSuccess(qrRequest);
    },
    onError: (err: unknown) => {
      const status = getApiErrorStatus(err);
      const code = getApiErrorCode(err);
      const uncertain =
        status === undefined || status >= 500 || code === 'IDEMPOTENCY_CONFLICT';
      setBookingUncertain(uncertain);
      if (!uncertain) bookingAttempt.current = null;
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể tạo đặt phòng. Vui lòng kiểm tra lại tính khả dụng của phòng.',
        ),
      );
    },
    onSettled: () => {
      bookingSubmitting.current = false;
    },
  });

  const { mutate } = mutation;

  const retryUncertainBooking = useCallback(() => {
    if (bookingSubmitting.current) return true;
    if (!bookingUncertain || !bookingAttempt.current) return false;
    bookingSubmitting.current = true;
    mutate(bookingAttempt.current);
    return true;
  }, [bookingUncertain, mutate]);

  const submitBooking = useCallback(
    (payload: CreateReservationDto, qrDepositAmount?: string) => {
      if (bookingSubmitting.current) return;
      const attempt = prepareBookingAttempt(
        bookingAttempt.current,
        payload,
        false,
        () => createIdempotencyKey('booking'),
      );
      if (qrDepositAmount) {
        attempt.qrDeposit = { amount: qrDepositAmount };
      }
      bookingAttempt.current = attempt;
      bookingSubmitting.current = true;
      mutate(attempt);
    },
    [mutate],
  );

  return {
    submitBooking,
    retryUncertainBooking,
    isCreatingReservation: mutation.isPending,
    bookingUncertain,
  };
}
