import React, { type ReactNode } from 'react';
import { Button, Space, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;

export interface DashboardHeaderProps {
  extra?: ReactNode;
  onRefresh: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = React.memo(
  ({ extra, onRefresh }) => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 20,
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <div>
        <Title level={4} style={{ margin: 0, color: '#0f172a' }}>
          Tổng Quan Điều Hành Khách Sạn
        </Title>
        <Text type="secondary" style={{ fontSize: 13 }}>
          Chỉ số vận hành thời gian thực, tồn phòng và tình hình kinh doanh Innvyra PMS.
        </Text>
      </div>

      <Space wrap>
        {extra}
        <Button icon={<ReloadOutlined />} onClick={onRefresh}>
          Làm mới
        </Button>
      </Space>
    </div>
  ),
);
