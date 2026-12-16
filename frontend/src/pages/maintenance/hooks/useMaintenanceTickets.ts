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
  CreateMaintenanceTicketDto,
  MaintenancePriority,
  MaintenanceTicketItem,
  MaintenanceTicketStatus,
} from '../../../types/operations.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

export interface MaintenanceTicketListParams {
  search: string;
  status?: MaintenanceTicketStatus;
  priority?: MaintenancePriority;
  page: number;
  pageSize: number;
}

export function useMaintenanceTicketList({
  search,
  status,
  priority,
  page,
  pageSize,
}: MaintenanceTicketListParams) {
  const trimmedSearch = search.trim();
  const query = useQuery({
    queryKey: [
      'maintenance-tickets',
      trimmedSearch,
      status,
      priority,
      page,
      pageSize,
    ],
    queryFn: () =>
      maintenanceApi.getTickets({
        search: trimmedSearch || undefined,
        status,
        priority,
        sortBy: 'reportedAt',
        sortOrder: 'desc',
        page,
        limit: pageSize,
      }),
    staleTime: 10000,
    placeholderData: keepPreviousData,
  });

  const ticketItems = query.data?.data?.items;
  const tickets: MaintenanceTicketItem[] = useMemo(
    () => (Array.isArray(ticketItems) ? ticketItems : []),
    [ticketItems],
  );
  const total = query.data?.data?.pagination?.total ?? 0;

  return {
    tickets,
    total,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useMaintenanceTicketStats() {
  const { data } = useQuery({
    queryKey: ['maintenance-tickets', 'stats'],
    queryFn: () => maintenanceApi.getTicketStats(),
    staleTime: 10000,
    placeholderData: keepPreviousData,
  });

  return useMemo(() => {
    const counts = new Map<MaintenanceTicketStatus, number>();
    for (const row of data?.data ?? []) {
      counts.set(row.status, row.count);
    }
    return {
      openTickets: counts.get('OPEN') ?? 0,
      inProgressTickets:
        (counts.get('ASSIGNED') ?? 0) + (counts.get('IN_PROGRESS') ?? 0),
      resolvedTickets: counts.get('RESOLVED') ?? 0,
      closedTickets: counts.get('CLOSED') ?? 0,
    };
  }, [data]);
}

export function useMaintenanceTicketDetail(
  ticketId: string | null | undefined,
  open: boolean,
) {
  return useQuery({
    queryKey: ['ticket-detail', ticketId],
    queryFn: () => maintenanceApi.getTicketById(ticketId!),
    enabled: Boolean(ticketId) && open,
  });
}

export function useCreateTicketMutation(onSuccess?: () => void) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateMaintenanceTicketDto) =>
      maintenanceApi.createTicket(dto),
    onSuccess: () => {
      appMessage.success('Đã báo cáo sự cố kỹ thuật thành công!');
      void queryClient.invalidateQueries({ queryKey: ['maintenance-tickets'] });
      onSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể tạo phiếu sự cố.'));
    },
  });
}

interface TicketActionCallbacks {
  selectedDetailId?: string | null;
  onAssignSuccess?: () => void;
  onResolveSuccess?: () => void;
  onCloseSuccess?: () => void;
  onCancelSuccess?: () => void;
}

export function useMaintenanceTicketMutations({
  selectedDetailId,
  onAssignSuccess,
  onResolveSuccess,
  onCloseSuccess,
  onCancelSuccess,
}: TicketActionCallbacks) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const invalidateTickets = () => {
    void queryClient.invalidateQueries({ queryKey: ['maintenance-tickets'] });
    if (selectedDetailId) {
      void queryClient.invalidateQueries({
        queryKey: ['ticket-detail', selectedDetailId],
      });
    }
  };

  const assignTicketMutation = useMutation({
    mutationFn: ({ id, staffId }: { id: string; staffId: string }) =>
      maintenanceApi.assignTicket(id, { staffId }),
    onSuccess: () => {
      appMessage.success('Phân công kỹ thuật viên thành công!');
      invalidateTickets();
      onAssignSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể phân công kỹ thuật viên.'),
      );
    },
  });

  const startRepairMutation = useMutation({
    mutationFn: (id: string) => maintenanceApi.startRepair(id),
    onSuccess: () => {
      appMessage.success('Đã bắt đầu sửa chữa!');
      invalidateTickets();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể bắt đầu sửa chữa.'));
    },
  });

  const resolveTicketMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      maintenanceApi.resolveTicket(id, { resolutionNotes: notes }),
    onSuccess: () => {
      appMessage.success('Đã báo cáo hoàn thành sửa chữa!');
      invalidateTickets();
      onResolveSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể báo cáo hoàn thành.'),
      );
    },
  });

  const closeTicketMutation = useMutation({
    mutationFn: (id: string) => maintenanceApi.closeTicket(id),
    onSuccess: () => {
      appMessage.success('Nghiệm thu & đóng phiếu sự cố thành công!');
      invalidateTickets();
      onCloseSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể đóng phiếu sự cố.'));
    },
  });

  const cancelTicketMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      maintenanceApi.cancelTicket(id, { cancellationReason: reason }),
    onSuccess: () => {
      appMessage.info('Đã hủy phiếu sự cố.');
      invalidateTickets();
      onCancelSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể hủy phiếu sự cố.'));
    },
  });

  return {
    assignTicketMutation,
    startRepairMutation,
    resolveTicketMutation,
    closeTicketMutation,
    cancelTicketMutation,
  };
}
