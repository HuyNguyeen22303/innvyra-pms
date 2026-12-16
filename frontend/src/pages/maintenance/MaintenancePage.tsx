import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { App as AntdApp, Button, Grid, Space, Typography } from 'antd';
import {
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { hotelSessionGeneration } from '../../auth/hotelSession.ts';
import { ResponsiveTabs as Tabs } from '../../components/responsive/ResponsiveTabs.tsx';
import { useHotelClock } from '../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../store/authStore.ts';
import { CreateBlockModal } from './components/CreateBlockModal.tsx';
import { CreateTicketModal } from './components/CreateTicketModal.tsx';
import { MaintenanceBlocksTab } from './components/MaintenanceBlocksTab.tsx';
import { MaintenanceTicketsTab } from './components/MaintenanceTicketsTab.tsx';
import {
  useCreateBlockMutation,
  useMaintenanceBlockStats,
} from './hooks/useMaintenanceBlocks.ts';
import { useMaintenanceRoomOptions } from './hooks/useMaintenanceLookups.ts';
import { useCreateTicketMutation } from './hooks/useMaintenanceTickets.ts';

const { Text, Title } = Typography;

export const MaintenancePage: React.FC = () => {
  const [directoryGeneration] = useState(hotelSessionGeneration);
  const { message: appMessage } = AntdApp.useApp();
  const screens = Grid.useBreakpoint();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const hotelDate = useHotelClock()?.date;

  const isAdminOrManager = ['ADMIN', 'MANAGER'].includes(user?.role || '');
  const canReportTicket = [
    'ADMIN',
    'MANAGER',
    'RECEPTIONIST',
    'HOUSEKEEPING',
    'TECHNICIAN',
  ].includes(user?.role || '');
  const canManageBlocks = isAdminOrManager;

  const [activeTab, setActiveTab] = useState<string>('tickets');
  const [ticketTotal, setTicketTotal] = useState<number>(0);
  const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] =
    useState<boolean>(false);
  const [isCreateBlockModalOpen, setIsCreateBlockModalOpen] =
    useState<boolean>(false);

  const { allBlocks } = useMaintenanceBlockStats(user?.hotelId);
  const roomOptions = useMaintenanceRoomOptions(
    isCreateTicketModalOpen || isCreateBlockModalOpen,
  );

  const createTicketMutation = useCreateTicketMutation(() => {
    setIsCreateTicketModalOpen(false);
  });

  const createBlockMutation = useCreateBlockMutation(() => {
    setIsCreateBlockModalOpen(false);
  });

  const handleRefresh = () => {
    void queryClient.refetchQueries({ queryKey: ['maintenance-tickets'] });
    void queryClient.refetchQueries({ queryKey: ['maintenance-blocks'] });
    appMessage.info('Đã làm mới dữ liệu bảo trì.');
  };

  const tabItems = useMemo(
    () => [
      {
        key: 'tickets',
        label: (
          <span>
            <ToolOutlined /> Phiếu sự cố kỹ thuật ({ticketTotal})
          </span>
        ),
        children: (
          <MaintenanceTicketsTab
            currentUser={user}
            isAdminOrManager={isAdminOrManager}
            directoryGeneration={directoryGeneration}
            onTotalChange={setTicketTotal}
          />
        ),
      },
      {
        key: 'blocks',
        label: (
          <span>
            <LockOutlined /> Lệnh khóa phòng bảo trì ({allBlocks})
          </span>
        ),
        children: (
          <MaintenanceBlocksTab
            currentUser={user}
            canManageBlocks={canManageBlocks}
          />
        ),
      },
    ],
    [
      allBlocks,
      canManageBlocks,
      directoryGeneration,
      isAdminOrManager,
      ticketTotal,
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
            Bảo trì & Khóa phòng Kỹ thuật
          </Title>
          <Text type="secondary">
            Xử lý sự cố trang thiết bị phòng, tiếp nhận sửa chữa và quản lý lệnh
            khóa phòng bảo trì.
          </Text>
        </div>

        <Space
          wrap
          size={[8, 8]}
          style={{ width: screens.xs ? '100%' : 'auto' }}
        >
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            Làm mới
          </Button>

          {canReportTicket && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              style={{ background: '#fa8c16', borderColor: '#fa8c16' }}
              onClick={() => setIsCreateTicketModalOpen(true)}
            >
              Báo cáo sự cố mới
            </Button>
          )}

          {canManageBlocks && (
            <Button
              type="primary"
              icon={<LockOutlined />}
              style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
              onClick={() => setIsCreateBlockModalOpen(true)}
            >
              Khóa phòng bảo trì
            </Button>
          )}
        </Space>
      </div>

      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />

      <CreateTicketModal
        open={isCreateTicketModalOpen}
        roomOptions={roomOptions}
        confirmLoading={createTicketMutation.isPending}
        onCancel={() => setIsCreateTicketModalOpen(false)}
        onSubmit={(dto) => createTicketMutation.mutate(dto)}
      />

      <CreateBlockModal
        open={isCreateBlockModalOpen}
        hotelDate={hotelDate}
        roomOptions={roomOptions}
        confirmLoading={createBlockMutation.isPending}
        onCancel={() => setIsCreateBlockModalOpen(false)}
        onSubmit={(dto) => createBlockMutation.mutate(dto)}
      />
    </div>
  );
};
