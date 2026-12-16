import React, { useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Grid,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined, HomeOutlined, PlusOutlined } from '@ant-design/icons';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type {
  DirtyRoomItem,
  HousekeepingTaskItem,
} from '../../../types/operations.types.ts';
import { getStaffDisplay } from '../../../utils/staffDirectory.ts';
import { useDirtyRoomsQueue } from '../hooks/useHousekeepingQueries.ts';
import { HousekeepingStatusTag } from './HousekeepingTags.tsx';

const { Text } = Typography;

export interface DirtyRoomsTabProps {
  currentUser: CurrentUser | null;
  canCreateTask: boolean;
  activeTaskByRoomId: Map<string, HousekeepingTaskItem>;
  getRoomTypeName: (roomTypeId: string) => string;
  onOpenTaskDetail: (taskId: string) => void;
  onCreateTaskForRoom: (room: DirtyRoomItem) => void;
}

export const DirtyRoomsTab: React.FC<DirtyRoomsTabProps> = React.memo(
  ({
    currentUser,
    canCreateTask,
    activeTaskByRoomId,
    getRoomTypeName,
    onOpenTaskDetail,
    onCreateTaskForRoom,
  }) => {
    const screens = Grid.useBreakpoint();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState<number>(10);

    const {
      dirtyRooms,
      total,
      lastPage,
      hasData,
      isLoading,
      isError,
      isPlaceholderData,
      refetch,
    } = useDirtyRoomsQueue(canCreateTask, page, pageSize);

    if (hasData && !isPlaceholderData && page > lastPage) {
      setPage(lastPage);
    }

    const columns = useMemo<ColumnsType<DirtyRoomItem>>(
      () => [
        {
          title: 'Số phòng',
          dataIndex: 'roomNumber',
          key: 'roomNumber',
          width: 140,
          render: (num: string) => (
            <Space size={6} style={{ whiteSpace: 'nowrap' }}>
              <HomeOutlined style={{ color: '#1b4d3e', fontSize: 16 }} />
              <Text strong style={{ fontSize: 16, color: '#1b4d3e' }}>
                #{num}
              </Text>
            </Space>
          ),
        },
        {
          title: 'Tầng',
          dataIndex: 'floorNumber',
          key: 'floorNumber',
          width: 100,
          render: (floor: number) => (
            <Tag color="blue" style={{ whiteSpace: 'nowrap' }}>
              Tầng {floor}
            </Tag>
          ),
        },
        {
          title: 'Hạng phòng',
          dataIndex: 'roomTypeId',
          key: 'roomTypeId',
          width: 180,
          render: (rtId: string) => (
            <Text style={{ whiteSpace: 'nowrap' }}>{getRoomTypeName(rtId)}</Text>
          ),
        },
        {
          title: 'Trạng thái Buồng phòng',
          dataIndex: 'housekeepingStatus',
          key: 'housekeepingStatus',
          width: 180,
          render: () => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Badge
                status="error"
                text={
                  <Text strong style={{ color: '#cf1322' }}>
                    Chờ dọn dẹp
                  </Text>
                }
              />
            </div>
          ),
        },
        {
          title: 'Trạng thái vận hành',
          dataIndex: 'physicalStatus',
          key: 'physicalStatus',
          width: 160,
          render: (status: string) => (
            <Tag
              color={status === 'ACTIVE' ? 'success' : 'error'}
              style={{ whiteSpace: 'nowrap' }}
            >
              {status === 'ACTIVE' ? 'Vận hành tốt' : 'Bảo trì / Khóa'}
            </Tag>
          ),
        },
        {
          title: 'Nhiệm vụ buồng phòng',
          key: 'taskActive',
          width: 220,
          render: (_, record) => {
            const existingTask = activeTaskByRoomId.get(String(record.id));
            if (existingTask) {
              const staffName = existingTask.assignedTo
                ? getStaffDisplay(existingTask.assignedTo, currentUser).fullName
                : null;
              return (
                <Space
                  orientation="vertical"
                  size={2}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  <HousekeepingStatusTag status={existingTask.status} />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {staffName ? `Người dọn: ${staffName}` : 'Chưa phân công'}
                  </Text>
                </Space>
              );
            }
            return (
              <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
                Chưa có lệnh dọn
              </Text>
            );
          },
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 150,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => {
            const existingTask = activeTaskByRoomId.get(String(record.id));
            if (existingTask) {
              return (
                <Button
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => onOpenTaskDetail(existingTask.id)}
                >
                  Xem nhiệm vụ
                </Button>
              );
            }
            return canCreateTask ? (
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
                onClick={() => onCreateTaskForRoom(record)}
              >
                Tạo việc dọn
              </Button>
            ) : null;
          },
        },
      ],
      [
        activeTaskByRoomId,
        canCreateTask,
        currentUser,
        getRoomTypeName,
        onCreateTaskForRoom,
        onOpenTaskDetail,
        screens.xs,
      ],
    );

    return (
      <Card style={{ borderRadius: 8 }}>
        <Alert
          type="info"
          showIcon
          title="Danh sách các phòng vật lý đang ở trạng thái Chờ dọn trên hệ thống"
          description="Phòng tự động chuyển sang Chờ dọn sau khi khách Check-out, Đổi phòng, hoặc khi Lệnh bảo trì được giải phóng. Bạn có thể bấm 'Tạo việc dọn' để kích hoạt chu trình dọn dẹp cho phòng."
          style={{ marginBottom: 16 }}
        />
        {isError && (
          <Alert
            type="error"
            showIcon
            title="Chưa tải được hàng đợi phòng bẩn"
            action={<Button onClick={() => void refetch()}>Thử lại</Button>}
          />
        )}
        <Table
          columns={columns}
          dataSource={dirtyRooms}
          rowKey="id"
          loading={isLoading}
          scroll={{ x: 1100 }}
          pagination={{
            current: Math.min(page, lastPage),
            pageSize,
            total,
            showSizeChanger: true,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize === pageSize ? nextPage : 1);
              setPageSize(nextSize);
            },
          }}
        />
      </Card>
    );
  },
);
