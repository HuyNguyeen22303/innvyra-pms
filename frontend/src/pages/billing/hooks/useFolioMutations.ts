import { useCallback, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import { billingApi, createIdempotencyKey } from '../../../api/billing.api.ts';
import type {
  CreateAdjustmentDto,
  CreatePaymentDto,
  CreateRefundDto,
  FolioDetailItem,
} from '../../../types/billing.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

interface UseFolioMutationsOptions {
  folio: FolioDetailItem | null;
  selectedReservationId: string;
  onPaymentSuccess?: () => void;
  onAdjustmentSuccess?: () => void;
  onRefundSuccess?: () => void;
  onCloseFolioSuccess?: () => void;
}

export function useFolioMutations({
  folio,
  selectedReservationId,
  onPaymentSuccess,
  onAdjustmentSuccess,
  onRefundSuccess,
  onCloseFolioSuccess,
}: UseFolioMutationsOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const financialAttempts = useRef(
    new Map<string, { payload: string; key: string }>(),
  );

  const financialKey = (operation: string, target: string, dto: object) => {
    const payload = JSON.stringify({ target, dto });
    let attempt = financialAttempts.current.get(operation);
    if (attempt?.payload !== payload) {
      attempt = { payload, key: createIdempotencyKey(operation) };
      financialAttempts.current.set(operation, attempt);
    }
    return attempt.key;
  };

  const refreshFinancialReports = useCallback(() => {
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        /^(report|dashboard)/.test(String(queryKey[0])),
    });
  }, [queryClient]);

  const resolveTargetReservationId = (explicitReservationId?: string) => {
    if (explicitReservationId) return String(explicitReservationId);
    if (folio?.reservationId) return String(folio.reservationId);
    return selectedReservationId ? String(selectedReservationId) : undefined;
  };

  const openFolioMutation = useMutation({
    mutationFn: (resId: string) => billingApi.openFolio(resId),
    onSuccess: (response, resId) => {
      appMessage.success('Đã mở Sổ công nợ Folio thành công.');
      const targetResId = String(resId);
      if (response.data) {
        queryClient.setQueryData(['billing-folio', targetResId], response);
      }
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio', targetResId],
      });
      void queryClient.invalidateQueries({ queryKey: ['billing-folio-items'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể mở Sổ công nợ Folio.'),
      );
    },
  });

  const paymentMutation = useMutation({
    mutationFn: ({
      folioId,
      dto,
    }: {
      folioId: string;
      dto: CreatePaymentDto;
    }) =>
      billingApi.createPayment(folioId, dto, financialKey('pay', folioId, dto)),
    onSuccess: () => {
      financialAttempts.current.delete('pay');
      refreshFinancialReports();
      appMessage.success('Ghi nhận giao dịch thu tiền thành công!');
      const targetResId = resolveTargetReservationId();
      if (targetResId) {
        void queryClient.invalidateQueries({
          queryKey: ['billing-folio', targetResId],
        });
      }
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-payments'],
      });
      onPaymentSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể ghi nhận thu tiền.'));
    },
  });

  const adjustmentMutation = useMutation({
    mutationFn: ({
      folioId,
      dto,
    }: {
      folioId: string;
      dto: CreateAdjustmentDto;
    }) =>
      billingApi.createAdjustment(
        folioId,
        dto,
        financialKey('adj', folioId, dto),
      ),
    onSuccess: () => {
      financialAttempts.current.delete('adj');
      refreshFinancialReports();
      appMessage.success('Điều chỉnh công nợ Folio thành công!');
      const targetResId = resolveTargetReservationId();
      if (targetResId) {
        void queryClient.invalidateQueries({
          queryKey: ['billing-folio', targetResId],
        });
      }
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({ queryKey: ['billing-folio-items'] });
      onAdjustmentSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể điều chỉnh công nợ.'),
      );
    },
  });

  const refundMutation = useMutation({
    mutationFn: ({
      paymentId,
      dto,
    }: {
      paymentId: string;
      dto: CreateRefundDto;
    }) =>
      billingApi.createRefund(
        paymentId,
        dto,
        financialKey('ref', paymentId, dto),
      ),
    onSuccess: () => {
      financialAttempts.current.delete('ref');
      refreshFinancialReports();
      appMessage.success(
        'Ghi nhận hoàn tiền thành công! Số dư nợ đã được cập nhật.',
      );
      const targetResId = resolveTargetReservationId();
      if (targetResId) {
        void queryClient.invalidateQueries({
          queryKey: ['billing-folio', targetResId],
        });
      }
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-payments'],
      });
      onRefundSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể ghi nhận hoàn tiền.'),
      );
    },
  });

  const closeFolioMutation = useMutation({
    mutationFn: (folioId: string) => billingApi.closeFolio(folioId),
    onSuccess: (response) => {
      appMessage.success('Đã đóng quyết toán Sổ công nợ Folio thành công!');
      const closedFolio = response?.data;
      const targetResId = resolveTargetReservationId(
        closedFolio?.reservationId,
      );
      if (targetResId && closedFolio) {
        queryClient.setQueryData(['billing-folio', targetResId], response);
        void queryClient.invalidateQueries({
          queryKey: ['billing-folio', targetResId],
        });
      }
      void queryClient.invalidateQueries({
        queryKey: ['billing-folio-summaries'],
      });
      onCloseFolioSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(
          err,
          'Không thể đóng Folio. Kiểm tra số dư bằng 0, hết giao dịch chờ và đơn đã checkout, hủy hoặc không đến.',
        ),
      );
    },
  });

  return {
    refreshFinancialReports,
    openFolioMutation,
    paymentMutation,
    adjustmentMutation,
    refundMutation,
    closeFolioMutation,
  };
}
