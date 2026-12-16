import React from 'react';
import { Tag } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import type {
  HousekeepingPriority,
  HousekeepingTaskStatus,
} from '../../../types/operations.types.ts';

export const HousekeepingPriorityTag: React.FC<{
  priority: HousekeepingPriority;
}> = ({ priority }) => {
  switch (priority) {
    case 'URGENT':
      return (
        <Tag color="#ff4d4f" style={{ fontWeight: 600 }}>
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
      return <Tag color="#8c8c8c">Ưu tiên thấp</Tag>;
    default:
      return <Tag>{priority}</Tag>;
  }
};

export const HousekeepingStatusTag: React.FC<{
  status: HousekeepingTaskStatus;
}> = ({ status }) => {
  switch (status) {
    case 'PENDING':
      return <Tag color="warning">Chờ dọn</Tag>;
    case 'IN_PROGRESS':
      return <Tag color="processing">Đang dọn</Tag>;
    case 'AWAITING_INSPECTION':
      return <Tag color="purple">Chờ kiểm tra</Tag>;
    case 'COMPLETED':
      return <Tag color="success">Sẵn sàng</Tag>;
    case 'CANCELLED':
      return <Tag color="default">Đã hủy</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
};
