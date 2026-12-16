import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App as AntdApp, Space } from 'antd';
import { Link } from 'react-router-dom';
import { staysApi } from '../../../api/stays.api.ts';
import type {
  CheckinDto,
  CheckoutDto,
  TransferRoomDto,
} from '../../../types/stays.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

export function useCheckinMutation(onSuccess?: () => void) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      reservationId,
      reservationRoomId,
      data,
    }: {
      reservationId: string;
      reservationRoomId: string;
      data: CheckinDto;
    }) => staysApi.checkin(reservationId, reservationRoomId, data),
    onSuccess: (res) => {
      const roomNum = res.data?.room?.roomNumber || '';
      appMessage.success(
        <Space>
          Check-in thành công cho phòng #{roomNum}!
          {res.data?.folioId && (
            <Link to={`/folios?reservationId=${res.data.reservationId}`}>
              Xem folio
            </Link>
          )}
        </Space>,
        6,
      );
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio', res.data.reservationId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-items', res.data.folioId],
      });
      void queryClient.invalidateQueries({ queryKey: ['stays'] });
      void queryClient.invalidateQueries({ queryKey: ['arrivalReservations'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-arrivals'] });
      void queryClient.invalidateQueries({ queryKey: ['report-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['report-reservations'] });
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      onSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể thực hiện check-in. Vui lòng kiểm tra lại trạng thái phòng.',
        ),
      );
    },
  });
}

interface StayActionCallbacks {
  onCheckoutSuccess?: () => void;
  onTransferSuccess?: () => void;
}

export function useStayActionMutations({
  onCheckoutSuccess,
  onTransferSuccess,
}: StayActionCallbacks) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const checkoutMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: CheckoutDto }) =>
      staysApi.checkout(id, data),
    onSuccess: (res) => {
      const roomNum = res.data?.room?.roomNumber || '';
      appMessage.success(
        `Trả phòng #${roomNum} thành công! Phòng đã chuyển sang trạng thái Chờ dọn.`,
        5,
      );
      void queryClient.invalidateQueries({ queryKey: ['stays'] });
      void queryClient.invalidateQueries({
        queryKey: ['stayDetail', res.data.stayId],
      });
      void queryClient.invalidateQueries({ queryKey: ['report-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['report-reservations'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
      onCheckoutSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể thực hiện trả phòng. Vui lòng kiểm tra lại.',
        ),
      );
    },
  });

  const transferMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: TransferRoomDto }) =>
      staysApi.transfer(id, data),
    onSuccess: (res, variables) => {
      const newRoom = res.data?.room?.roomNumber || '';
      appMessage.success(
        `Đổi phòng sang #${newRoom} thành công! Phòng cũ đã chuyển sang trạng thái Chờ dọn.`,
        5,
      );
      void queryClient.invalidateQueries({ queryKey: ['stays'] });
      void queryClient.invalidateQueries({
        queryKey: ['stayDetail', variables.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['report-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      onTransferSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể chuyển phòng. Vui lòng kiểm tra lại trạng thái phòng đích.',
        ),
      );
    },
  });

  return {
    checkoutMutation,
    transferMutation,
  };
}
