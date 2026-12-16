import React, { useMemo } from 'react';
import { Badge, Button, Card, Empty, Grid, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CalendarOutlined,
  LoginOutlined,
  RightOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { ReservationSummaryItem } from '../../../types/reservations.types.ts';
import { arrivalDayDiff } from '../../../utils/arrivalSort.ts';

const { Text } = Typography;

export interface PendingArrivalsTabProps {
  arrivalReservations: ReservationSummaryItem[];
  isLoading: boolean;
  canWrite: boolean;
  hotelDate?: string;
  onOpenCheckin: (reservation: ReservationSummaryItem) => void;
}

export const PendingArrivalsTab: React.FC<PendingArrivalsTabProps> = React.memo(
  ({ arrivalReservations, isLoading, canWrite, hotelDate, onOpenCheckin }) => {
    const screens = Grid.useBreakpoint();

    const arrivalColumns = useMemo<ColumnsType<ReservationSummaryItem>>(
      () => [
        {
          title: 'Mã đơn đặt',
          dataIndex: 'confirmationCode',
          key: 'confirmationCode',
          width: 170,
          render: (code: string) => (
            <Text strong style={{ color: '#1677ff' }}>
              {code}
            </Text>
          ),
        },
        {
          title: 'Khách hàng',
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
                  {record.bookerGuest?.fullName}
                </Text>
              </div>
            </Space>
          ),
        },
        {
          title: 'Lịch trình nhận - trả',
          key: 'dates',
          width: 220,
          render: (_, record) => {
            const dayDiff = hotelDate
              ? arrivalDayDiff(record.checkInDate, hotelDate)
              : null;
            const isTodayArrival = dayDiff === 0;
            return (
              <div style={{ whiteSpace: 'nowrap' }}>
                <Space size={4}>
                  <CalendarOutlined style={{ color: '#8c8c8c' }} />
                  <Text strong={isTodayArrival}>
                    {dayjs(record.checkInDate).format('DD/MM/YYYY')}
                  </Text>
                  <RightOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />
                  <Text>{dayjs(record.checkOutDate).format('DD/MM/YYYY')}</Text>
                </Space>
                <div style={{ marginTop: 2 }}>
                  {dayDiff === 0 ? (
                    <Tag color="green" style={{ fontSize: 11, margin: 0 }}>
                      Đến hôm nay
                    </Tag>
                  ) : dayDiff !== null && dayDiff > 0 ? (
                    <Tag color="default" style={{ fontSize: 11, margin: 0 }}>
                      {dayDiff} ngày nữa
                    </Tag>
                  ) : dayDiff !== null && dayDiff < 0 ? (
                    <Tag color="error" style={{ fontSize: 11, margin: 0 }}>
                      Quá hạn {Math.abs(dayDiff)} ngày
                    </Tag>
                  ) : null}
                </div>
              </div>
            );
          },
        },
        {
          title: 'Quy mô',
          key: 'size',
          width: 140,
          render: (_, record) => (
            <div>
              <Tag color="cyan">
                {record.totalRooms} phòng • {record.totalNights} đêm
              </Tag>
            </div>
          ),
        },
        {
          title: 'Trạng thái đơn',
          dataIndex: 'status',
          key: 'status',
          width: 150,
          render: (status: string) =>
            status === 'PARTIALLY_CHECKED_IN' ? (
              <Badge
                status="processing"
                text={
                  <Text strong style={{ color: '#0958d9', whiteSpace: 'nowrap' }}>
                    Nhận 1 phần
                  </Text>
                }
              />
            ) : (
              <Badge
                status="warning"
                text={
                  <Text strong style={{ color: '#d46b08', whiteSpace: 'nowrap' }}>
                    Chờ nhận phòng
                  </Text>
                }
              />
            ),
        },
        {
          title: 'Thao tác Check-in',
          key: 'action',
          width: 160,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => (
            <Button
              type="primary"
              icon={<LoginOutlined />}
              size="middle"
              onClick={() => onOpenCheckin(record)}
              disabled={!canWrite}
            >
              Làm thủ tục
            </Button>
          ),
        },
      ],
      [canWrite, hotelDate, onOpenCheckin, screens.xs],
    );

    return (
      <Card
        styles={{ body: { padding: 0 } }}
        variant="outlined"
        style={{ borderRadius: 8 }}
      >
        <Table
          columns={arrivalColumns}
          dataSource={arrivalReservations}
          rowKey="id"
          loading={isLoading}
          pagination={{
            pageSize: 10,
            showTotal: (total) => `Tổng cộng ${total} đơn chờ nhận phòng`,
          }}
          locale={{
            emptyText: (
              <Empty description="Hiện không có đơn đặt phòng nào đang chờ check-in." />
            ),
          }}
          scroll={{ x: 1200 }}
        />
      </Card>
    );
  },
);
