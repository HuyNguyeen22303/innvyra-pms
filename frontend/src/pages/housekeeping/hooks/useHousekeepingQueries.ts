import { useCallback, useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { housekeepingApi } from '../../../api/housekeeping.api.ts';
import { roomTypesApi } from '../../../api/rooms.api.ts';
import type {
  DirtyRoomItem,
  HousekeepingTaskItem,
} from '../../../types/operations.types.ts';

export function useHousekeepingTasks() {
  const query = useQuery({
    queryKey: ['housekeeping-tasks'],
    queryFn: () =>
      housekeepingApi.getAll({
        limit: 20,
        sortOrder: 'desc',
        sortBy: 'createdAt',
      }),
    staleTime: 10000,
  });

  const rawTasks = query.data?.data;
  const taskList: HousekeepingTaskItem[] = useMemo(
    () => (Array.isArray(rawTasks) ? rawTasks : rawTasks?.items || []),
    [rawTasks],
  );

  const grouped = useMemo(() => {
    const pendingTasks: HousekeepingTaskItem[] = [];
    const inProgressTasks: HousekeepingTaskItem[] = [];
    const awaitingTasks: HousekeepingTaskItem[] = [];
    const completedTasks: HousekeepingTaskItem[] = [];
    const activeTaskByRoomId = new Map<string, HousekeepingTaskItem>();

    for (const task of taskList) {
      if (task.status === 'PENDING') pendingTasks.push(task);
      else if (task.status === 'IN_PROGRESS') inProgressTasks.push(task);
      else if (task.status === 'AWAITING_INSPECTION') awaitingTasks.push(task);
      else if (task.status === 'COMPLETED') completedTasks.push(task);

      if (task.status !== 'COMPLETED' && task.status !== 'CANCELLED') {
        const key = String(task.roomId);
        if (!activeTaskByRoomId.has(key)) {
          activeTaskByRoomId.set(key, task);
        }
      }
    }

    return {
      pendingTasks,
      inProgressTasks,
      awaitingTasks,
      completedTasks,
      activeTaskByRoomId,
    };
  }, [taskList]);

  return {
    taskList,
    ...grouped,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useDirtyRoomsQueue(
  enabled: boolean,
  page: number,
  pageSize: number,
) {
  const query = useQuery({
    queryKey: ['dirty-rooms', 'queue', page, pageSize],
    queryFn: ({ signal }) =>
      housekeepingApi.getDirtyRooms({ page, limit: pageSize }, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 10000,
  });

  const dirtyRooms: DirtyRoomItem[] = query.data?.data.items ?? [];
  const total = query.data?.data.pagination.total ?? 0;
  const lastPage = Math.max(1, query.data?.data.pagination.totalPages ?? 1);

  return {
    dirtyRooms,
    total,
    lastPage,
    hasData: Boolean(query.data),
    isLoading: query.isFetching,
    isError: query.isError,
    isPlaceholderData: query.isPlaceholderData,
    refetch: query.refetch,
  };
}

export function useHousekeepingTaskDetail(
  taskId: string | null,
  open: boolean,
) {
  return useQuery({
    queryKey: ['housekeeping-task-detail', taskId],
    queryFn: () => housekeepingApi.getById(taskId!),
    enabled: Boolean(taskId) && open,
  });
}

export function useRoomTypeNameLookup() {
  const { data: roomTypesList = [] } = useQuery({
    queryKey: ['roomTypes', 'lookup'],
    queryFn: ({ signal }) => roomTypesApi.getLookup(signal),
    staleTime: 60000,
  });

  const roomTypeNames = useMemo(
    () => new Map<string, string>(roomTypesList.map((rt) => [String(rt.id), rt.name])),
    [roomTypesList],
  );

  return useCallback(
    (roomTypeId: string): string =>
      roomTypeNames.get(String(roomTypeId)) ?? `Hạng #${roomTypeId}`,
    [roomTypeNames],
  );
}
