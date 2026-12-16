import React, { useMemo } from 'react';
import {
  Badge,
  Button,
  Card,
  Empty,
  Grid,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CalendarOutlined,
  EyeOutlined,
  LogoutOutlined,
  SwapOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { StayStatus, StaySummaryItem } from '../../../types/stays.types.ts';
import { STAY_STATUS_CONFIG, type StayRow } from '../stays.constants.ts';

const { Text } = Typography;

export interface InHouseStaysTableProps {
  stayRows: StayRow[];
  isLoading: boolean;
  page: number;
  pageSize: number;
  total: number;
  canWrite: boolean;
  onPageChange: (page: number, pageSize: number) => void;
  onViewDetail: (stayId: string) => void;
  onTransfer: (record: StaySummaryItem) => void;
  onExtend: (reservationId: string) => void;
  onCheckout: (record: StaySummaryItem) => void;
}

export const InHouseStaysTable: React.FC<InHouseStaysTableProps> = React.memo(
  ({
    stayRows,
    isLoading,
    page,
    pageSize,
    total,
    canWrite,
    onPageChange,
    onViewDetail,
    onTransfer,
    onExtend,
    onCheckout,
  }) => {
    const screens = Grid.useBreakpoint();

    const stayColumns = useMemo<ColumnsType<StayRow>>(
      () => [
        {
          title: 'Số phòng',
          key: 'roomNumber',
          width: 130,
          render: (_, record) => (
            <Space size={6}>
              <div
                style={{
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: '#f0f5ff',
                  border: '1px solid #adc6ff',
                  fontWeight: 700,
                  fontSize: 14,
                  color: '#1d39c4',
                }}
              >
                #{record.room.roomNumber}
              </div>
            </Space>
          ),
        },
        {
          title: 'Hạng phòng',
          key: 'roomType',
          width: 170,
          render: (_, record) => (
            <div>
              <Text strong>{record.roomType?.name}</Text>
              <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                {record.roomType?.code}
              </div>
            </div>
          ),
        },
        {
          title: 'Khách lưu trú',
          key: 'guest',
          width: 200,
          render: (_, record) => (
            <Space style={{ whiteSpace: 'nowrap' }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  backgroundColor: '#e6f4ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#1677ff',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                <UserOutlined />
              </div>
              <div>
                <Text strong style={{ whiteSpace: 'nowrap' }}>
                  {record.bookerGuest?.fullName || 'Khách lưu trú'}
                </Text>
              </div>
            </Space>
          ),
        },
        {
          title: 'Mã đơn đặt',
          dataIndex: 'confirmationCode',
          key: 'confirmationCode',
          width: 170,
          render: (code: string) => (
            <Text copyable style={{ color: '#1677ff', fontWeight: 600 }}>
              {code}
            </Text>
          ),
        },
        {
          title: 'Thời gian nhận phòng',
          key: 'actualCheckinAt',
          width: 170,
          render: (_, record) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Text>{record.checkinText}</Text>
              <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                {record.checkinWeekday}
              </div>
            </div>
          ),
        },
        {
          title: 'Thời gian trả phòng',
          key: 'actualCheckoutAt',
          width: 170,
          render: (_, record) =>
            record.actualCheckoutAt ? (
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text>{record.checkoutText}</Text>
                <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                  {record.checkoutWeekday}
                </div>
              </div>
            ) : (
              <Text type="secondary" italic style={{ whiteSpace: 'nowrap' }}>
                Đang lưu trú
              </Text>
            ),
        },
        {
          title: 'Trạng thái',
          dataIndex: 'status',
          key: 'status',
          width: 140,
          render: (status: StayStatus) => {
            const conf = STAY_STATUS_CONFIG[status] || {
              text: status,
              color: 'default',
              badgeStatus: 'default' as const,
            };
            return (
              <Badge
                status={conf.badgeStatus}
                text={
                  <Text strong style={{ whiteSpace: 'nowrap' }}>
                    {conf.text}
                  </Text>
                }
              />
            );
          },
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 150,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => {
            const isInHouse = record.status === 'CHECKED_IN';
            return (
              <Space size="small">
                <Tooltip title="Xem chi tiết lượt lưu trú">
                  <Button
                    type="text"
                    icon={<EyeOutlined />}
                    onClick={() => onViewDetail(record.stayId)}
                  />
                </Tooltip>
                {canWrite && isInHouse && (
                  <>
                    <Tooltip title="Đổi phòng">
                      <Button
                        type="text"
                        icon={<SwapOutlined style={{ color: '#fa8c16' }} />}
                        onClick={() => onTransfer(record)}
                      />
                    </Tooltip>
                    <Tooltip title="Gia hạn lưu trú">
                      <Button
                        type="text"
                        icon={<CalendarOutlined style={{ color: '#1677ff' }} />}
                        onClick={() => onExtend(record.reservationId)}
                      />
                    </Tooltip>
                    <Tooltip title="Trả phòng (Check-out)">
                      <Button
                        type="text"
                        danger
                        icon={<LogoutOutlined />}
                        onClick={() => onCheckout(record)}
                      />
                    </Tooltip>
                  </>
                )}
              </Space>
            );
          },
        },
      ],
      [canWrite, onCheckout, onExtend, onTransfer, onViewDetail, screens.xs],
    );

    return (
      <Card
        styles={{ body: { padding: 0 } }}
        variant="outlined"
        style={{ borderRadius: 8 }}
      >
        <Table
          columns={stayColumns}
          dataSource={stayRows}
          rowKey="stayId"
          loading={isLoading}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['10', '15', '30', '50'],
            onChange: onPageChange,
            showTotal: (t) => `Tổng cộng ${t} lượt lưu trú`,
          }}
          locale={{
            emptyText: (
              <Empty description="Chưa có lượt lưu trú nào phù hợp điều kiện lọc." />
            ),
          }}
          scroll={{ x: 1200 }}
        />
      </Card>
    );
  },
);
