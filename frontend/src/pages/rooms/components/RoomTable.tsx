import React, { useMemo } from 'react';
import { Button, Card, Popconfirm, Space, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  EditOutlined,
  StopOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type {
  HousekeepingStatus,
  PhysicalStatus,
  RoomItem,
} from '../../../types/rooms.types.ts';

const { Text } = Typography;

const renderHKTag = (status: HousekeepingStatus) => {
  const meta: Record<HousekeepingStatus, { color: string; label: string }> = {
    READY: { color: 'green', label: 'Sẵn sàng' },
    DIRTY: { color: 'volcano', label: 'Chờ dọn' },
    CLEANING: { color: 'processing', label: 'Đang dọn' },
    INSPECTION: { color: 'purple', label: 'Chờ kiểm tra' },
  };
  return (
    <Tag color={meta[status]?.color || 'default'}>
      {meta[status]?.label || status}
    </Tag>
  );
};

const renderPhysicalTag = (status: PhysicalStatus) => {
  if (status === 'ACTIVE') return null;
  const meta: Record<PhysicalStatus, { color: string; label: string }> = {
    ACTIVE: { color: 'default', label: 'Bình thường' },
    MAINTENANCE: { color: 'error', label: 'Đang bảo trì' },
    OUT_OF_SERVICE: { color: 'warning', label: 'Ngừng vận hành' },
  };
  return (
    <Tag icon={<ToolOutlined />} color={meta[status]?.color}>
      {meta[status]?.label}
    </Tag>
  );
};

export interface RoomTableProps {
  rooms: RoomItem[];
  loading: boolean;
  canManage: boolean;
  onEdit: (room: RoomItem) => void;
  onToggleActive: (params: { id: string; currentActive: boolean }) => void;
}

export const RoomTable: React.FC<RoomTableProps> = React.memo(
  ({ rooms, loading, canManage, onEdit, onToggleActive }) => {
    const columns = useMemo<ColumnsType<RoomItem>>(
      () => [
        {
          title: 'Số phòng',
          dataIndex: 'roomNumber',
          key: 'roomNumber',
          width: 120,
          render: (num: string) => (
            <span style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
              P.{num}
            </span>
          ),
        },
        {
          title: 'Tầng',
          dataIndex: 'floorNumber',
          key: 'floorNumber',
          width: 90,
          render: (floor: number) => <Tag color="blue">Tầng {floor}</Tag>,
        },
        {
          title: 'Hạng phòng',
          key: 'roomType',
          width: 180,
          render: (_: unknown, record: RoomItem) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Text strong style={{ color: '#0f172a' }}>
                {record.roomType?.name}
              </Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                {record.roomType?.code}
              </div>
            </div>
          ),
        },
        {
          title: 'Lưu trú',
          dataIndex: 'occupancyStatus',
          key: 'occupancyStatus',
          width: 150,
          render: (status: string) =>
            status === 'OCCUPIED' ? (
              <Tag color="cyan" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                ĐANG CÓ KHÁCH
              </Tag>
            ) : (
              <Tag
                color="default"
                style={{ fontWeight: 500, whiteSpace: 'nowrap' }}
              >
                Phòng trống
              </Tag>
            ),
        },
        {
          title: 'Trạng thái vệ sinh',
          dataIndex: 'housekeepingStatus',
          key: 'housekeepingStatus',
          width: 160,
          render: (status: HousekeepingStatus) => (
            <div style={{ whiteSpace: 'nowrap' }}>{renderHKTag(status)}</div>
          ),
        },
        {
          title: 'Vận hành / Kỹ thuật',
          dataIndex: 'physicalStatus',
          key: 'physicalStatus',
          width: 180,
          render: (status: PhysicalStatus, record: RoomItem) => (
            <Space size={4} style={{ whiteSpace: 'nowrap' }}>
              {renderPhysicalTag(status)}
              {record.notes && (
                <Tooltip title={record.notes}>
                  <Text type="secondary" style={{ fontSize: 11, cursor: 'help' }}>
                    (Ghi chú)
                  </Text>
                </Tooltip>
              )}
            </Space>
          ),
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 130,
          align: 'center',
          render: (_: unknown, record: RoomItem) => {
            if (!canManage) {
              return (
                <Tooltip title="Chỉ Quản lý hoặc Quản trị viên mới có quyền thao tác">
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Chỉ xem
                  </Text>
                </Tooltip>
              );
            }

            return (
              <Space size="small">
                <Button
                  type="text"
                  icon={<EditOutlined style={{ color: '#1b4d3e' }} />}
                  onClick={() => onEdit(record)}
                />
                <Popconfirm
                  title={
                    record.isActive
                      ? 'Vô hiệu hóa phòng này?'
                      : 'Kích hoạt lại phòng này?'
                  }
                  description={
                    record.isActive
                      ? 'Phòng sẽ không còn khả dụng để phân phòng.'
                      : 'Phòng sẽ được đưa trở lại hoạt động.'
                  }
                  onConfirm={() =>
                    onToggleActive({
                      id: record.id,
                      currentActive: record.isActive,
                    })
                  }
                  okText="Đồng ý"
                  cancelText="Hủy"
                >
                  <Button
                    type="text"
                    danger={record.isActive}
                    icon={
                      record.isActive ? (
                        <StopOutlined />
                      ) : (
                        <CheckCircleOutlined style={{ color: '#15803d' }} />
                      )
                    }
                  />
                </Popconfirm>
              </Space>
            );
          },
        },
      ],
      [canManage, onEdit, onToggleActive],
    );

    return (
      <Card
        variant="outlined"
        style={{
          borderRadius: 12,
          borderColor: '#cbd5e1',
          boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
        }}
      >
        <Table
          dataSource={rooms}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          size="middle"
          scroll={{ x: 1000 }}
        />
      </Card>
    );
  },
);
