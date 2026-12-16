import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import { housekeepingApi } from '../../../api/housekeeping.api.ts';
import { getInventoryErrorMessage } from '../../../api/inventory.api.ts';
import type { CompleteMaterialsDto } from '../../../api/supplies.api.ts';
import type {
  CreateHousekeepingTaskDto,
  InspectHousekeepingTaskDto,
} from '../../../types/operations.types.ts';
import { getApiErrorMessage } from '../../../utils/apiError.ts';

export function useCreateHousekeepingTaskMutation(onSuccess?: () => void) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateHousekeepingTaskDto) => housekeepingApi.create(dto),
    onSuccess: () => {
      appMessage.success('Đã tạo nhiệm vụ dọn phòng thành công!');
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dirty-rooms'] });
      onSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể tạo nhiệm vụ dọn phòng.'),
      );
    },
  });
}

interface HousekeepingActionCallbacks {
  selectedDetailId?: string | null;
  onAssignSuccess?: () => void;
  onCompleteSuccess?: () => void;
  onInspectSuccess?: () => void;
  onCancelSuccess?: () => void;
}

export function useHousekeepingActionMutations({
  selectedDetailId,
  onAssignSuccess,
  onCompleteSuccess,
  onInspectSuccess,
  onCancelSuccess,
}: HousekeepingActionCallbacks) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const invalidateDetail = () => {
    if (selectedDetailId) {
      void queryClient.invalidateQueries({
        queryKey: ['housekeeping-task-detail', selectedDetailId],
      });
    }
  };

  const assignMutation = useMutation({
    mutationFn: ({ id, staffId }: { id: string; staffId: string }) =>
      housekeepingApi.assign(id, { staffId }),
    onSuccess: () => {
      appMessage.success('Phân công nhân viên buồng phòng thành công!');
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      invalidateDetail();
      onAssignSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể phân công nhân viên.'),
      );
    },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => housekeepingApi.start(id),
    onSuccess: () => {
      appMessage.success('Đã bắt đầu dọn phòng!');
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['dirty-rooms'] });
      invalidateDetail();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể bắt đầu dọn phòng.'));
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: CompleteMaterialsDto }) =>
      housekeepingApi.complete(id, dto),
    onSuccess: (result) => {
      appMessage.success(
        result.data.status === 'AWAITING_INSPECTION'
          ? 'Đã ghi nhận vật tư và gửi phòng chờ nghiệm thu.'
          : 'Lượt dọn đã được ghi nhận trước đó. Đã cập nhật trạng thái hiện tại.',
      );
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      invalidateDetail();
      onCompleteSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getInventoryErrorMessage(err, 'Không thể hoàn thành dọn phòng.'),
      );
    },
  });

  const inspectMutation = useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: InspectHousekeepingTaskDto;
    }) => housekeepingApi.inspect(id, dto),
    onSuccess: (_data, variables) => {
      if (variables.dto.passed) {
        appMessage.success(
          'Nghiệm thu ĐẠT! Phòng đã chuyển sang trạng thái Sẵn sàng.',
        );
      } else {
        appMessage.warning(
          'Đã từ chối nghiệm thu. Nhiệm vụ quay về Chờ xử lý và phòng về trạng thái Chờ dọn.',
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dirty-rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      invalidateDetail();
      onInspectSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(
        getApiErrorMessage(err, 'Không thể ghi nhận kết quả nghiệm thu.'),
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      housekeepingApi.cancel(id, { reason }),
    onSuccess: () => {
      appMessage.info(
        'Đã hủy nhiệm vụ dọn phòng. Phòng giữ nguyên trạng thái Chờ dọn.',
      );
      void queryClient.invalidateQueries({ queryKey: ['housekeeping-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dirty-rooms'] });
      invalidateDetail();
      onCancelSuccess?.();
    },
    onError: (err: unknown) => {
      appMessage.error(getApiErrorMessage(err, 'Không thể hủy nhiệm vụ.'));
    },
  });

  return {
    assignMutation,
    startMutation,
    completeMutation,
    inspectMutation,
    cancelMutation,
  };
}
