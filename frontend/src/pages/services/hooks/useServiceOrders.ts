import { useDeferredValue, useState } from 'react';
import { App as AntdApp } from 'antd';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { billingApi } from '../../../api/billing.api.ts';
import type {
  CreateServiceOrderDto,
  ServiceOrderItem,
  ServiceOrderStatus,
} from '../../../types/billing.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

interface UseServiceOrdersOptions {
  onCreateSuccess: () => void;
  onCancelSuccess: () => void;
}

export function useServiceOrders({
  onCreateSuccess,
  onCancelSuccess,
}: UseServiceOrdersOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<
    ServiceOrderStatus | undefined
  >(undefined);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const searchTerm = searchKeyword.trim().replace(/^#+/, '');

  const {
    data: ordersRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['billing-orders', statusFilter, searchTerm, page, pageSize],
    queryFn: () =>
      billingApi.getServiceOrders({
        page,
        limit: pageSize,
        search: searchTerm || undefined,
        status: statusFilter,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      }),
    placeholderData: keepPreviousData,
  });

  const orderList: ServiceOrderItem[] = ordersRes?.data?.items || [];
  const deferredOrderList = useDeferredValue(orderList);
  const tableOrderList =
    deferredOrderList.length > 0 ? deferredOrderList : orderList;
  const total = ordersRes?.data?.pagination?.total || 0;

  const createMutation = useMutation({
    mutationFn: (dto: CreateServiceOrderDto) =>
      billingApi.createServiceOrder(dto),
    onSuccess: () => {
      appMessage.success('Đã tạo yêu cầu dịch vụ thành công!');
      onCreateSuccess();
      queryClient.invalidateQueries({ queryKey: ['billing-orders'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể tạo yêu cầu dịch vụ.'),
      );
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => billingApi.completeServiceOrder(id),
    onSuccess: () => {
      appMessage.success(
        'Đã hoàn thành yêu cầu dịch vụ! Tiền dịch vụ đã được ghi nợ vào Folio.',
      );
      queryClient.invalidateQueries({ queryKey: ['billing-orders'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-items'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-summaries'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể hoàn thành dịch vụ.'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      billingApi.cancelServiceOrder(id, { reason }),
    onSuccess: () => {
      appMessage.info('Đã hủy yêu cầu dịch vụ.');
      onCancelSuccess();
      queryClient.invalidateQueries({ queryKey: ['billing-orders'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể hủy yêu cầu dịch vụ.'),
      );
    },
  });

  return {
    tableOrderList,
    total,
    isLoading,
    refetch,
    statusFilter,
    setStatusFilter,
    searchKeyword,
    setSearchKeyword,
    page,
    setPage,
    pageSize,
    setPageSize,
    createOrder: createMutation.mutate,
    isCreating: createMutation.isPending,
    completeOrder: completeMutation.mutate,
    completeOrderPending: completeMutation.isPending,
    cancelOrder: cancelMutation.mutate,
    isCancelling: cancelMutation.isPending,
  };
}
