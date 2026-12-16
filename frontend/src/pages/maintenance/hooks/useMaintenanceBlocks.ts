import { useMemo } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import { maintenanceApi } from '../../../api/maintenance.api.ts';
import type {
  CreateMaintenanceBlockDto,
  MaintenanceBlockItem,
  MaintenanceBlockStatus,
} from '../../../types/operations.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

export interface MaintenanceBlockListParams {
  hotelId?: string;
  status?: MaintenanceBlockStatus;
  page: number;
  pageSize: number;
}

export function useMaintenanceBlockList({
  hotelId,
  status,
  page,
  pageSize,
}: MaintenanceBlockListParams) {
  const query = useQuery({
    queryKey: ['maintenance-blocks', 'list', hotelId, status, page, pageSize],
    queryFn: ({ signal }) =>
      maintenanceApi.getBlocks(
        {
          page,
          limit: pageSize,
          status,
        },
        signal,
      ),
    staleTime: 10000,
    placeholderData: keepPreviousData,
  });

  const rawBlocks = query.data?.data;
  const blocks: MaintenanceBlockItem[] = useMemo(
    () => (Array.isArray(rawBlocks?.items) ? rawBlocks.items : []),
    [rawBlocks],
  );
  const total = rawBlocks?.pagination?.total ?? 0;
  const lastPage = Math.max(1, rawBlocks?.pagination?.totalPages ?? 1);

  return {
    blocks,
    total,
    lastPage,
    hasData: Boolean(query.data),
    isLoading: query.isFetching,
    isPlaceholderData: query.isPlaceholderData,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useMaintenanceBlockStats(hotelId?: string) {
  const query = useQuery({
    queryKey: ['maintenance-blocks', 'stats', hotelId],
    queryFn: ({ signal }) => maintenanceApi.getBlockStats(signal),
    staleTime: 10000,
  });

  const stats = useMemo(() => {
    const rows = query.data?.data;
    if (!rows) {
      return {
        activeBlocks: '—' as number | string,
        scheduledBlocks: '—' as number | string,
        releasedBlocks: '—' as number | string,
        allBlocks: '—' as number | string,
      };
    }
    return {
      activeBlocks: rows.find((row) => row.status === 'ACTIVE')?.count ?? 0,
      scheduledBlocks:
        rows.find((row) => row.status === 'SCHEDULED')?.count ?? 0,
      releasedBlocks: rows.find((row) => row.status === 'RELEASED')?.count ?? 0,
      allBlocks: rows.reduce((total, row) => total + row.count, 0),
    };
  }, [query.data]);

  return {
    ...stats,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useMaintenanceBlockDetail(
  blockId: string | null | undefined,
  open: boolean,
) {
  return useQuery({
    queryKey: ['block-detail', blockId],
    queryFn: () => maintenanceApi.getBlockById(blockId!),
    enabled: Boolean(blockId) && open,
  });
}

function getCreateBlockErrorMessage(err: unknown): string {
  const payload = (
    err as {
      response?: {
        data?: { details?: Array<{ message?: string }> };
      };
    }
  )?.response?.data;
  const firstDetail =
    Array.isArray(payload?.details) && payload.details.length > 0
      ? payload.details[0]?.message
      : undefined;
  if (firstDetail === 'Use a half-open interval of 1–365 nights') {
    return 'Khoảng thời gian khóa phòng phải từ 1 đến 365 đêm (Ngày kết thúc phải sau Ngày bắt đầu ít nhất 1 ngày).';
  }
  return firstDetail || getApiErrorMessage(err, 'Không thể tạo lệnh khóa phòng.');
}

export function useCreateBlockMutation(onSuccess?: () => void) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateMaintenanceBlockDto) =>
      maintenanceApi.createBlock(dto),
    onSuccess: () => {
      appMessage.success('Đã tạo lệnh khóa phòng bảo trì thành công!');
      void queryClient.invalidateQueries({ queryKey: ['maintenance-blocks'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      onSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getCreateBlockErrorMessage(err));
    },
  });
}

interface BlockActionCallbacks {
  selectedDetailId?: string | null;
  onReleaseSuccess?: () => void;
  onCancelSuccess?: () => void;
}

export function useMaintenanceBlockMutations({
  selectedDetailId,
  onReleaseSuccess,
  onCancelSuccess,
}: BlockActionCallbacks) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const invalidateDetail = () => {
    if (selectedDetailId) {
      void queryClient.invalidateQueries({
        queryKey: ['block-detail', selectedDetailId],
      });
    }
  };

  const releaseBlockMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      maintenanceApi.releaseBlock(id, { notes }),
    onSuccess: () => {
      appMessage.success(
        'Mở khóa phòng thành công! Phòng đã chuyển sang Chờ dọn và tự động tạo việc dọn phòng.',
      );
      void queryClient.invalidateQueries({ queryKey: ['maintenance-blocks'] });
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dirty-rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      invalidateDetail();
      onReleaseSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể mở khóa phòng.'));
    },
  });

  const cancelBlockMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      maintenanceApi.cancelBlock(id, { reason }),
    onSuccess: () => {
      appMessage.info('Đã hủy lệnh bảo trì đã lên lịch tương lai.');
      void queryClient.invalidateQueries({ queryKey: ['maintenance-blocks'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      invalidateDetail();
      onCancelSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể hủy lệnh bảo trì.'));
    },
  });

  return {
    releaseBlockMutation,
    cancelBlockMutation,
  };
}
