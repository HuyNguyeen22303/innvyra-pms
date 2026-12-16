import { useCallback, useDeferredValue, useState } from 'react';
import { App as AntdApp } from 'antd';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getInventoryErrorMessage,
  inventoryApi,
} from '../../../api/inventory.api.ts';
import type {
  CreateItemDto,
  StockStatusFilter,
  UpdateItemDto,
} from '../../../types/inventory.types.ts';

interface UseInventoryItemsOptions {
  onCreateSuccess: () => void;
  onUpdateSuccess: () => void;
}

export function useInventoryItems({
  onCreateSuccess,
  onUpdateSuccess,
}: UseInventoryItemsOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(
    undefined,
  );
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [stockStatusFilter, setStockStatusFilter] =
    useState<StockStatusFilter>('ALL');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const {
    data: itemsRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'inventory',
      'items',
      page,
      pageSize,
      search,
      categoryFilter,
      activeFilter,
      stockStatusFilter,
    ],
    queryFn: () =>
      inventoryApi.getItems({
        page,
        limit: pageSize,
        search: search.trim() || undefined,
        categoryId: categoryFilter || undefined,
        isActive:
          activeFilter === 'all' ? undefined : activeFilter === 'active',
        stockStatus: stockStatusFilter,
      }),
    placeholderData: keepPreviousData,
  });

  const itemList = itemsRes?.data?.items || [];
  const total = itemsRes?.data?.pagination?.total || 0;
  const deferredItemList = useDeferredValue(itemList);
  const tableItemList =
    deferredItemList.length > 0 ? deferredItemList : itemList;

  const createMutation = useMutation({
    mutationFn: (dto: CreateItemDto) => inventoryApi.createItem(dto),
    onSuccess: () => {
      appMessage.success('Đã thêm mặt hàng vật tư mới thành công!');
      onCreateSuccess();
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getInventoryErrorMessage(err, 'Không thể tạo vật tư mới.'),
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateItemDto }) =>
      inventoryApi.updateItem(id, dto),
    onSuccess: () => {
      appMessage.success('Đã cập nhật thông tin vật tư thành công!');
      onUpdateSuccess();
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getInventoryErrorMessage(err, 'Không thể cập nhật vật tư.'),
      );
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => inventoryApi.deactivateItem(id),
    onSuccess: () => {
      appMessage.success('Đã ngừng hoạt động vật tư thành công!');
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err: unknown) => {
      appMessage.error(
        getInventoryErrorMessage(err, 'Không thể ngừng hoạt động vật tư.'),
      );
    },
  });

  const resetFilters = useCallback(() => {
    setCategoryFilter(undefined);
    setStockStatusFilter('ALL');
    setActiveFilter('all');
    setPage(1);
  }, []);

  return {
    tableItemList,
    total,
    isLoading,
    refetch,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    activeFilter,
    setActiveFilter,
    stockStatusFilter,
    setStockStatusFilter,
    page,
    setPage,
    pageSize,
    setPageSize,
    resetFilters,
    createItem: createMutation.mutate,
    isCreating: createMutation.isPending,
    updateItem: updateMutation.mutate,
    isUpdating: updateMutation.isPending,
    deactivateItem: deactivateMutation.mutate,
    deactivateItemPending: deactivateMutation.isPending,
  };
}
