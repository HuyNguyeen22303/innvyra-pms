import React, { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { App as AntdApp, Button, Space, Typography } from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  SyncOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { hotelSessionGeneration } from '../../auth/hotelSession.ts';
import { ResponsiveTabs as Tabs } from '../../components/responsive/ResponsiveTabs.tsx';
import { useAuthStore } from '../../store/authStore.ts';
import type { DirtyRoomItem } from '../../types/operations.types.ts';
import { CreateHousekeepingTaskModal } from './components/CreateHousekeepingTaskModal.tsx';
import { DirtyRoomsTab } from './components/DirtyRoomsTab.tsx';
import { HousekeepingKanbanTab } from './components/HousekeepingKanbanTab.tsx';
import { HousekeepingKpiCards } from './components/HousekeepingKpiCards.tsx';
import { HousekeepingTaskDrawer } from './components/HousekeepingTaskDrawer.tsx';
import { useCreateHousekeepingTaskMutation } from './hooks/useHousekeepingMutations.ts';
import {
  useDirtyRoomsQueue,
  useHousekeepingTasks,
  useRoomTypeNameLookup,
} from './hooks/useHousekeepingQueries.ts';

const { Text, Title } = Typography;

export const HousekeepingPage: React.FC = () => {
  const [directoryGeneration] = useState(hotelSessionGeneration);
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const isAdminOrManager = ['ADMIN', 'MANAGER'].includes(user?.role || '');
  const canCreateTask = ['ADMIN', 'MANAGER', 'RECEPTIONIST'].includes(
    user?.role || '',
  );

  const [activeTab, setActiveTab] = useState<string>('kanban');
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState<boolean>(false);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [initialDirtyRoom, setInitialDirtyRoom] = useState<
    DirtyRoomItem | undefined
  >(undefined);

  const {
    taskList,
    pendingTasks,
    inProgressTasks,
    awaitingTasks,
    completedTasks,
    activeTaskByRoomId,
    isLoading: isTasksLoading,
  } = useHousekeepingTasks();

  const { total: dirtyTotal } = useDirtyRoomsQueue(canCreateTask, 1, 10);
  const getRoomTypeName = useRoomTypeNameLookup();

  const createMutation = useCreateHousekeepingTaskMutation(() => {
    setIsCreateModalOpen(false);
    setInitialDirtyRoom(undefined);
  });

  const handleOpenDetail = useCallback((taskId: string) => {
    setDetailTaskId(taskId);
    setIsDetailDrawerOpen(true);
  }, []);

  const handleCreateForRoom = useCallback((room: DirtyRoomItem) => {
    setInitialDirtyRoom(room);
    setIsCreateModalOpen(true);
  }, []);

  const handleRefresh = useCallback(() => {
    void queryClient.refetchQueries({ queryKey: ['housekeeping-tasks'] });
    if (canCreateTask) {
      void queryClient.refetchQueries({ queryKey: ['dirty-rooms'] });
    }
    appMessage.info('Đã làm mới dữ liệu buồng phòng.');
  }, [appMessage, canCreateTask, queryClient]);

  const tabItems = useMemo(
    () => [
      {
        key: 'kanban',
        label: (
          <span>
            <SyncOutlined /> Bảng tiến độ công việc ({taskList.length})
          </span>
        ),
        children: (
          <HousekeepingKanbanTab
            currentUser={user}
            isAdminOrManager={isAdminOrManager}
            directoryGeneration={directoryGeneration}
            selectedDetailId={isDetailDrawerOpen ? detailTaskId : null}
            isLoading={isTasksLoading}
            pendingTasks={pendingTasks}
            inProgressTasks={inProgressTasks}
            awaitingTasks={awaitingTasks}
            completedTasks={completedTasks}
            getRoomTypeName={getRoomTypeName}
            onOpenDetail={handleOpenDetail}
          />
        ),
      },
      ...(canCreateTask
        ? [
            {
              key: 'dirtyQueue',
              label: (
                <span>
                  <WarningOutlined style={{ color: '#cf1322' }} /> Hàng đợi
                  phòng bẩn ({dirtyTotal})
                </span>
              ),
              children: (
                <DirtyRoomsTab
                  currentUser={user}
                  canCreateTask={canCreateTask}
                  activeTaskByRoomId={activeTaskByRoomId}
                  getRoomTypeName={getRoomTypeName}
                  onOpenTaskDetail={handleOpenDetail}
                  onCreateTaskForRoom={handleCreateForRoom}
                />
              ),
            },
          ]
        : []),
    ],
    [
      activeTaskByRoomId,
      awaitingTasks,
      canCreateTask,
      completedTasks,
      detailTaskId,
      directoryGeneration,
      dirtyTotal,
      getRoomTypeName,
      handleCreateForRoom,
      handleOpenDetail,
      inProgressTasks,
      isAdminOrManager,
      isDetailDrawerOpen,
      isTasksLoading,
      pendingTasks,
      taskList.length,
      user,
    ],
  );

  return (
    <div style={{ padding: '0 8px 32px 8px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 20,
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0, color: '#1b4d3e' }}>
            Quản lý Buồng phòng
          </Title>
          <Text type="secondary">
            Chu trình dọn dẹp vệ sinh: Chờ dọn ➔ Đang dọn ➔ Chờ kiểm tra ➔ Sẵn
            sàng.
          </Text>
        </div>

        <Space>
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            Làm mới
          </Button>

          {canCreateTask && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
              onClick={() => {
                setInitialDirtyRoom(undefined);
                setIsCreateModalOpen(true);
              }}
            >
              Tạo việc dọn phòng
            </Button>
          )}
        </Space>
      </div>

      <HousekeepingKpiCards
        pendingCount={pendingTasks.length}
        inProgressCount={inProgressTasks.length}
        awaitingCount={awaitingTasks.length}
        completedCount={completedTasks.length}
      />

      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />

      <CreateHousekeepingTaskModal
        open={isCreateModalOpen}
        canCreateTask={canCreateTask}
        initialRoom={initialDirtyRoom}
        confirmLoading={createMutation.isPending}
        getRoomTypeName={getRoomTypeName}
        onCancel={() => {
          setIsCreateModalOpen(false);
          setInitialDirtyRoom(undefined);
        }}
        onSubmit={(dto) => createMutation.mutate(dto)}
      />

      <HousekeepingTaskDrawer
        open={isDetailDrawerOpen}
        taskId={detailTaskId}
        currentUser={user}
        getRoomTypeName={getRoomTypeName}
        onClose={() => {
          setIsDetailDrawerOpen(false);
          setDetailTaskId(null);
        }}
      />
    </div>
  );
};
