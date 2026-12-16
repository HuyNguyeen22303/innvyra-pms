import React from 'react';
import { Tag } from 'antd';
import {
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  LockOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import type {
  MaintenanceBlockStatus,
  MaintenancePriority,
  MaintenanceTicketStatus,
} from '../../../types/operations.types.ts';

export const MaintenancePriorityTag: React.FC<{ priority: MaintenancePriority }> = ({
  priority,
}) => {
  switch (priority) {
    case 'CRITICAL':
      return (
        <Tag color="#ff4d4f" style={{ fontWeight: 700 }}>
          <ExclamationCircleOutlined /> Khẩn cấp
        </Tag>
      );
    case 'HIGH':
      return (
        <Tag color="#fa8c16" style={{ fontWeight: 600 }}>
          Ưu tiên cao
        </Tag>
      );
    case 'NORMAL':
      return <Tag color="#1677ff">Bình thường</Tag>;
    case 'LOW':
      return <Tag color="#8c8c8c">Thấp</Tag>;
    default:
      return <Tag>{priority}</Tag>;
  }
};

export const MaintenanceTicketStatusTag: React.FC<{
  status: MaintenanceTicketStatus;
}> = ({ status }) => {
  switch (status) {
    case 'OPEN':
      return <Tag color="error">Mới báo cáo</Tag>;
    case 'ASSIGNED':
      return <Tag color="warning">Đã phân công</Tag>;
    case 'IN_PROGRESS':
      return <Tag color="processing">Đang sửa chữa</Tag>;
    case 'RESOLVED':
      return <Tag color="purple">Đã sửa xong</Tag>;
    case 'CLOSED':
      return <Tag color="success">Đã nghiệm thu</Tag>;
    case 'CANCELLED':
      return <Tag color="default">Đã hủy</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
};

export const MaintenanceBlockStatusTag: React.FC<{
  status: MaintenanceBlockStatus;
}> = ({ status }) => {
  switch (status) {
    case 'ACTIVE':
      return (
        <Tag color="error" icon={<LockOutlined />}>
          Đang khóa sửa chữa
        </Tag>
      );
    case 'SCHEDULED':
      return (
        <Tag color="warning" icon={<ClockCircleOutlined />}>
          Đã lên lịch
        </Tag>
      );
    case 'RELEASED':
      return (
        <Tag color="success" icon={<UnlockOutlined />}>
          Đã mở khóa
        </Tag>
      );
    case 'CANCELLED':
      return <Tag color="default">Đã hủy</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
};
