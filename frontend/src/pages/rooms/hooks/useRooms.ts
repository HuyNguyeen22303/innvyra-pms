import { useCallback, useState } from 'react';
import { App as AntdApp } from 'antd';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { roomsApi, roomTypesApi } from '../../../api/rooms.api.ts';
import type {
  CreateRoomDto,
  HousekeepingStatus,
  PhysicalStatus,
} from '../../../types/rooms.types.ts';
import {
  getApiErrorCode,
  getApiErrorMessage,
} from '../../../utils/apiError.ts';

function getRoomMutationError(err: unknown, fallback: string): string {
  if (getApiErrorCode(err) === 'SUBSCRIPTION_LIMIT_REACHED') {
    return 'Đã đạt hạn mức phòng hoạt động của gói. Liên hệ Innvyra để đổi gói.';
  }
  return getApiErrorMessage(err, fallback);
}

interface UseRoomsOptions {
  onCreateSuccess: () => void;
  onUpdateSuccess: () => void;
}

export function useRooms({ onCreateSuccess, onUpdateSuccess }: UseRoomsOptions) {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [selectedFloor, setSelectedFloor] = useState<number | undefined>(undefined);
  const [selectedRoomType, setSelectedRoomType] = useState<string | undefined>(undefined);
  const [selectedHK, setSelectedHK] = useState<HousekeepingStatus | undefined>(undefined);
  const [selectedPhysical, setSelectedPhysical] = useState<PhysicalStatus | undefined>(undefined);
  const [searchNumber, setSearchNumber] = useState<string>('');

  const { data: roomTypes = [] } = useQuery({
    queryKey: ['roomTypes', 'lookup'],
    queryFn: ({ signal }) => roomTypesApi.getLookup(signal),
  });

  const {
    data: roomsRes,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: [
      'rooms',
      'list',
      page,
      pageSize,
      selectedFloor,
      selectedRoomType,
      selectedHK,
      selectedPhysical,
      searchNumber,
    ],
    queryFn: ({ signal }) =>
      roomsApi.getAll(
        {
          page,
          limit: pageSize,
          floorNumber: selectedFloor,
          roomTypeId: selectedRoomType,
          housekeepingStatus: selectedHK,
          physicalStatus: selectedPhysical,
          search: searchNumber.trim() || undefined,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

  const rooms = roomsRes?.data.items ?? [];
  const total = roomsRes?.data.pagination.total ?? 0;
  const lastPage = Math.max(1, roomsRes?.data.pagination.totalPages ?? 1);
  if (roomsRes && !isFetching && page > lastPage) {
    setPage(lastPage);
  }

  const createMutation = useMutation({
    mutationFn: (data: CreateRoomDto) => roomsApi.create(data),
    onSuccess: () => {
      appMessage.success('Tạo phòng mới thành công!');
      onCreateSuccess();
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getRoomMutationError(err, 'Không thể tạo phòng.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateRoomDto> }) =>
      roomsApi.update(id, data),
    onSuccess: () => {
      appMessage.success('Cập nhật phòng thành công!');
      onUpdateSuccess();
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getRoomMutationError(err, 'Cập nhật thất bại.'));
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, currentActive }: { id: string; currentActive: boolean }) =>
      currentActive
        ? roomsApi.deactivate(id)
        : roomsApi.update(id, { isActive: true }),
    onSuccess: (_, vars) => {
      appMessage.success(
        vars.currentActive ? 'Đã vô hiệu hóa phòng!' : 'Đã kích hoạt lại phòng!',
      );
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
    onError: (err: unknown) => {
      appMessage.error(getRoomMutationError(err, 'Thao tác không thành công.'));
    },
  });

  const resetFilters = useCallback(() => {
    setSelectedFloor(undefined);
    setSelectedRoomType(undefined);
    setSelectedHK(undefined);
    setSelectedPhysical(undefined);
    setPage(1);
  }, []);

  return {
    roomTypes,
    rooms,
    total,
    isFetching,
    isError,
    refetch,
    page,
    setPage,
    pageSize,
    setPageSize,
    selectedFloor,
    setSelectedFloor,
    selectedRoomType,
    setSelectedRoomType,
    selectedHK,
    setSelectedHK,
    selectedPhysical,
    setSelectedPhysical,
    searchNumber,
    setSearchNumber,
    resetFilters,
    createRoom: createMutation.mutate,
    updateRoom: updateMutation.mutate,
    toggleRoomActive: toggleActiveMutation.mutate,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
  };
}
