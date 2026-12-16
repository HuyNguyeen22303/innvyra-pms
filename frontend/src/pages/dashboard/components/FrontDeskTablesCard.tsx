import React, { useMemo } from 'react';
import { Alert, Button, Card, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { HomeOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { Link, useNavigate } from 'react-router-dom';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { ResponsiveTabs as Tabs } from '../../../components/responsive/ResponsiveTabs.tsx';
import type { ReservationSummaryItem } from '../../../types/reservations.types.ts';
import type { StaySummaryItem } from '../../../types/stays.types.ts';
import { formatVnd } from '../../../utils/currency.ts';
import { DASHBOARD_PAGE_SIZE } from '../hooks/useFrontDeskDashboard.ts';

const { Text } = Typography;

export interface FrontDeskTablesCardProps {
  isXs?: boolean;
  arrivalsList: ReservationSummaryItem[];
  isArrivalsLoading: boolean;
  arrivalsError: unknown;
  arrivalsPage: number;
  onArrivalsPageChange: (page: number) => void;
  inHouseList: StaySummaryItem[];
  inHouseTotal?: number;
  isInHouseLoading: boolean;
  inHouseError: unknown;
  inHousePage: number;
  onInHousePageChange: (page: number) => void;
}

export const FrontDeskTablesCard: React.FC<FrontDeskTablesCardProps> = React.memo(
  ({
    isXs,
    arrivalsList,
    isArrivalsLoading,
    arrivalsError,
    arrivalsPage,
    onArrivalsPageChange,
    inHouseList,
    inHouseTotal,
    isInHouseLoading,
    inHouseError,
    inHousePage,
    onInHousePageChange,
  }) => {
    const navigate = useNavigate();

    const arrivalColumns = useMemo<ColumnsType<ReservationSummaryItem>>(
      () => [
        {
          title: 'Khách hàng',
          key: 'guest',
          width: 170,
          render: (_, r) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Text
                strong
                style={{ color: '#0f172a', fontSize: 13, whiteSpace: 'nowrap' }}
              >
                {r.bookerGuest?.fullName}
              </Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                #{r.confirmationCode}
              </div>
            </div>
          ),
        },
        {
          title: 'Khoảng thời gian',
          key: 'dates',
          width: 170,
          render: (_, r) => (
            <div style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              {dayjs(r.checkInDate).format('DD/MM')} ➔{' '}
              {dayjs(r.checkOutDate).format('DD/MM')}
              <span style={{ color: '#64748b', marginLeft: 6 }}>
                ({r.totalNights} đêm)
              </span>
            </div>
          ),
        },
        {
          title: 'Số phòng',
          dataIndex: 'totalRooms',
          key: 'totalRooms',
          width: 100,
          render: (rooms: number) => <Tag color="blue">{rooms} phòng</Tag>,
        },
        {
          title: 'Tổng tiền',
          dataIndex: 'totalAmount',
          key: 'totalAmount',
          width: 130,
          render: (val: string) => (
            <Text strong style={{ color: '#1b4d3e', whiteSpace: 'nowrap' }}>
              {formatVnd(val)}
            </Text>
          ),
        },
        {
          title: 'Hành động',
          key: 'action',
          width: 110,
          render: (_, r) => (
            <Button
              type="primary"
              size="small"
              icon={<LoginOutlined />}
              style={{
                backgroundColor: '#1b4d3e',
                borderColor: '#1b4d3e',
                fontSize: 12,
              }}
              onClick={() =>
                navigate(`/stays?tab=arrivals&reservationId=${r.id}`)
              }
            >
              Check-in
            </Button>
          ),
        },
      ],
      [navigate],
    );

    const inHouseColumns = useMemo<ColumnsType<StaySummaryItem>>(
      () => [
        {
          title: 'Phòng',
          key: 'room',
          width: 110,
          render: (_, s) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Text strong style={{ color: '#1b4d3e', fontSize: 14 }}>
                #{s.room?.roomNumber}
              </Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                {s.roomType?.name}
              </div>
            </div>
          ),
        },
        {
          title: 'Khách lưu trú',
          key: 'guest',
          width: 180,
          render: (_, s) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              <Text
                strong
                style={{ color: '#0f172a', fontSize: 13, whiteSpace: 'nowrap' }}
              >
                {s.bookerGuest?.fullName || 'Khách lưu trú'}
              </Text>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                #{s.confirmationCode}
              </div>
            </div>
          ),
        },
        {
          title: 'Nhận phòng lúc',
          dataIndex: 'actualCheckinAt',
          key: 'checkinAt',
          width: 160,
          render: (val: string) => (
            <Text style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              {dayjs(val).format('DD/MM/YYYY HH:mm')}
            </Text>
          ),
        },
        {
          title: 'Trạng thái',
          key: 'status',
          width: 120,
          render: () => <Tag color="success">Đang lưu trú</Tag>,
        },
        {
          title: 'Hành động',
          key: 'action',
          width: 120,
          render: (_, stay) => (
            <Link to={`/stays?stayId=${stay.stayId}`}>Xem chi tiết</Link>
          ),
        },
      ],
      [],
    );

    const tabItems = useMemo(
      () => [
        {
          key: 'arrivals',
          label: (
            <Space size={4}>
              <LoginOutlined />
              <span>
                Khách Đến ({arrivalsError ? '—' : arrivalsList.length} đơn)
              </span>
            </Space>
          ),
          children: arrivalsError ? (
            <Alert
              type="error"
              showIcon
              title="Không tải được danh sách khách đến. Vui lòng thử Làm mới."
            />
          ) : (
            <Table
              columns={arrivalColumns}
              dataSource={arrivalsList}
              rowKey="id"
              loading={isArrivalsLoading}
              pagination={{
                current: arrivalsPage,
                pageSize: DASHBOARD_PAGE_SIZE,
                onChange: onArrivalsPageChange,
                showSizeChanger: false,
                showTotal: (total) => `${total} đơn chờ nhận phòng trong ngày`,
              }}
              size="small"
              scroll={{ x: 680 }}
            />
          ),
        },
        {
          key: 'in-house',
          label: (
            <Space size={4}>
              <HomeOutlined />
              <span>
                Đang Lưu Trú ({inHouseError ? '—' : inHouseTotal ?? '—'} lượt)
              </span>
            </Space>
          ),
          children: inHouseError ? (
            <Alert
              type="error"
              showIcon
              title="Không tải được danh sách lưu trú. Vui lòng thử Làm mới."
            />
          ) : (
            <Table
              columns={inHouseColumns}
              dataSource={inHouseList}
              rowKey="stayId"
              loading={isInHouseLoading}
              pagination={{
                current: inHousePage,
                pageSize: DASHBOARD_PAGE_SIZE,
                total: inHouseTotal ?? 0,
                onChange: onInHousePageChange,
                showSizeChanger: false,
                showTotal: (total) => `${total} lượt đang lưu trú`,
              }}
              size="small"
              scroll={{ x: 700 }}
            />
          ),
        },
      ],
      [
        arrivalColumns,
        arrivalsError,
        arrivalsList,
        arrivalsPage,
        inHouseColumns,
        inHouseError,
        inHouseList,
        inHousePage,
        inHouseTotal,
        isArrivalsLoading,
        isInHouseLoading,
        onArrivalsPageChange,
        onInHousePageChange,
      ],
    );

    return (
      <Card
        style={{ borderRadius: 8, border: '1px solid #e2e8f0' }}
        styles={{ body: { padding: isXs ? '8px 8px' : '8px 16px' } }}
      >
        <Tabs defaultActiveKey="arrivals" items={tabItems} />
      </Card>
    );
  },
);
