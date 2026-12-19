import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Grid,
  Pagination,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  CalendarOutlined,
  LeftOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maintenanceApi } from '../../api/maintenance.api.ts';
import { collectPages } from '../../api/pagination.ts';
import { reservationsApi } from '../../api/reservations.api.ts';
import { roomsApi, roomTypesApi } from '../../api/rooms.api.ts';
import { staysApi } from '../../api/stays.api.ts';
import { ResponsiveFilters } from '../../components/responsive/ResponsiveFilters.tsx';
import { useHotelClock } from '../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../store/authStore.ts';
import type { RoomItem, RoomTypeItem } from '../../types/rooms.types.ts';
import { hotelClock } from '../../utils/hotelDate.ts';
import {
  filterMatrixRooms,
  groupBlocksByRoom,
  type RoomStayEntry,
} from '../../utils/roomMatrix.ts';
import { RoomMatrixDetailDrawer } from './components/RoomMatrixDetailDrawer.tsx';
import {
  RoomMatrixGrid,
  type SelectedMatrixCell,
} from './components/RoomMatrixGrid.tsx';
import { UnassignedReservationsPanel } from './components/UnassignedReservationsPanel.tsx';

const { Title, Text } = Typography;
const ROOMS_PER_PAGE = 50;
const DAYS_COUNT = 7;
const NO_ROOMS: RoomItem[] = [];
const NO_ROOM_TYPES: RoomTypeItem[] = [];

export const RoomMatrixPage: React.FC = () => {
  const clock = useHotelClock();
  const timezone = useAuthStore((state) => state.user?.hotel?.timezone);
  if (!clock || !timezone) {
    return (
      <Alert
        type="error"
        showIcon
        title="Chưa xác định được múi giờ khách sạn"
      />
    );
  }
  return <RoomMatrix today={clock.date} timezone={timezone} />;
};

const RoomMatrix: React.FC<{ today: string; timezone: string }> = ({
  today,
  timezone,
}) => {
  const screens = Grid.useBreakpoint();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const userRole = user?.role || '';
  const canReadStays = [
    'ADMIN',
    'MANAGER',
    'RECEPTIONIST',
    'ACCOUNTANT',
  ].includes(userRole);
  const canReadMaintenance = [
    'ADMIN',
    'MANAGER',
    'RECEPTIONIST',
    'HOUSEKEEPING',
    'TECHNICIAN',
  ].includes(userRole);

  const [startOverride, setStartDate] = useState<Dayjs | null>(null);
  const startDate = useMemo(
    () => startOverride ?? dayjs(today),
    [startOverride, today],
  );
  const until = startDate.add(DAYS_COUNT, 'day').format('YYYY-MM-DD');
  const [roomPage, setRoomPage] = useState(1);
  const [reservationPage, setReservationPage] = useState(1);
  const [selectedCell, setSelectedCell] = useState<SelectedMatrixCell | null>(
    null,
  );

  const [floorFilter, setFloorFilter] = useState<number | 'ALL'>('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string | 'ALL'>('ALL');

  const dateColumns = useMemo(() => {
    const list: Dayjs[] = [];
    for (let i = 0; i < DAYS_COUNT; i++) {
      list.push(startDate.add(i, 'day'));
    }
    return list;
  }, [startDate]);

  const roomsQuery = useQuery({
    queryKey: ['rooms', 'lookup'],
    queryFn: ({ signal }) => roomsApi.getLookup(signal),
    staleTime: 60000,
  });
  const roomsList = roomsQuery.data ?? NO_ROOMS;

  const roomTypesQuery = useQuery({
    queryKey: ['roomTypes', 'lookup'],
    queryFn: ({ signal }) => roomTypesApi.getLookup(signal),
    staleTime: 60000,
  });
  const roomTypesList = roomTypesQuery.data ?? NO_ROOM_TYPES;

  const roomTypeMap = useMemo(() => {
    const map = new Map<string, RoomTypeItem>();
    roomTypesList.forEach((rt) => map.set(String(rt.id), rt));
    return map;
  }, [roomTypesList]);

  const staysQuery = useQuery({
    queryKey: ['stays', 'calendar'],
    queryFn: ({ signal }) =>
      staysApi.getAllPages({ status: 'CHECKED_IN' }, signal),
    enabled: canReadStays,
    staleTime: 30000,
  });

  const blocksQuery = useQuery({
    queryKey: ['maintenance-blocks', 'calendar', until],
    queryFn: async ({ signal }) =>
      (
        await Promise.all(
          (['ACTIVE', 'SCHEDULED'] as const).map((status) =>
            collectPages(
              (page) =>
                maintenanceApi.getBlocks(
                  { status, toDate: until, limit: 100, page },
                  signal,
                ),
              signal,
            ),
          ),
        )
      ).flat(),
    enabled: canReadMaintenance,
    staleTime: 30000,
  });

  const reservationsQuery = useQuery({
    queryKey: ['reservations', 'calendar', reservationPage],
    queryFn: ({ signal }) =>
      reservationsApi.getAll(
        { status: 'CONFIRMED', limit: 8, page: reservationPage },
        signal,
      ),
    enabled: canReadStays,
    staleTime: 60000,
  });

  const confirmedReservations = reservationsQuery.data?.data.items ?? [];
  const reservationTotal = reservationsQuery.data?.data.pagination.total;
  const matrixQueries = useMemo(
    () => [
      roomsQuery,
      roomTypesQuery,
      ...(canReadStays ? [staysQuery] : []),
      ...(canReadMaintenance ? [blocksQuery] : []),
    ],
    [
      blocksQuery,
      canReadMaintenance,
      canReadStays,
      roomTypesQuery,
      roomsQuery,
      staysQuery,
    ],
  );
  const allQueries = useMemo(
    () => [...matrixQueries, ...(canReadStays ? [reservationsQuery] : [])],
    [canReadStays, matrixQueries, reservationsQuery],
  );

  const refresh = useCallback(() => {
    setSelectedCell(null);
    void queryClient.invalidateQueries({ queryKey: ['rooms', 'count'] });
    void Promise.all(allQueries.map((query) => query.refetch()));
  }, [allQueries, queryClient]);

  const roomStays = useMemo(
    () =>
      new Map<string, RoomStayEntry>(
        (staysQuery.data ?? []).flatMap((stay) => {
          const date =
            hotelClock(timezone, new Date(stay.actualCheckinAt))?.date ??
            stay.checkInDate;
          return stay.room && date
            ? [
                [
                  stay.room.id,
                  { stay, date, checkOutDate: stay.checkOutDate },
                ] as const,
              ]
            : [];
        }),
      ),
    [staysQuery.data, timezone],
  );

  const roomBlocks = useMemo(
    () => groupBlocksByRoom(blocksQuery.data ?? []),
    [blocksQuery.data],
  );

  const filteredRooms = useMemo(
    () =>
      filterMatrixRooms(roomsList, {
        floorFilter,
        roomTypeFilter,
        statusFilter,
      }),
    [roomsList, floorFilter, roomTypeFilter, statusFilter],
  );

  const currentPage = Math.min(
    roomPage,
    Math.max(1, Math.ceil(filteredRooms.length / ROOMS_PER_PAGE)),
  );
  const visibleRooms = useMemo(
    () =>
      filteredRooms.slice(
        (currentPage - 1) * ROOMS_PER_PAGE,
        currentPage * ROOMS_PER_PAGE,
      ),
    [currentPage, filteredRooms],
  );

  const floors = useMemo(() => {
    const set = new Set<number>();
    roomsList.forEach((r) => set.add(r.floorNumber));
    return Array.from(set).sort((a, b) => a - b);
  }, [roomsList]);

  const closeDetail = useCallback(() => setSelectedCell(null), []);

  const resetFilters = useCallback(() => {
    setFloorFilter('ALL');
    setRoomTypeFilter('ALL');
    setStatusFilter('ALL');
    setRoomPage(1);
  }, []);

  return (
    <div style={{ padding: '4px 0' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, color: '#0f172a' }}>
            <CalendarOutlined style={{ marginRight: 8, color: '#1b4d3e' }} />
            Sơ Đồ Phòng Theo Thời Gian
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Bảng ma trận trực quan trạng thái lưu trú, đặt phòng và khóa phòng
            theo từng ngày.
          </Text>
        </div>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={refresh}
            loading={allQueries.some((query) => query.isFetching)}
          >
            Làm mới
          </Button>
          <Button
            onClick={() => setStartDate(null)}
            style={{ borderColor: '#1b4d3e', color: '#1b4d3e' }}
          >
            Hôm nay
          </Button>
          <Space.Compact>
            <Button
              icon={<LeftOutlined />}
              onClick={() => setStartDate(startDate.subtract(7, 'day'))}
            >
              Tuần trước
            </Button>
            <Button
              icon={<RightOutlined />}
              onClick={() => setStartDate(startDate.add(7, 'day'))}
            >
              Tuần sau
            </Button>
          </Space.Compact>
          <DatePicker
            value={startDate}
            onChange={(val) => {
              if (val) setStartDate(val.startOf('day'));
            }}
            format="DD/MM/YYYY"
            allowClear={false}
          />
        </Space>
      </div>

      {!canReadStays && (
        <Alert
          type="info"
          showIcon
          title="Chế độ xem sơ đồ phòng vận hành"
          description="Tài khoản của bạn hiển thị sơ đồ phòng vật lý và lệnh bảo trì. Chi tiết đơn đặt phòng và hồ sơ khách hàng chỉ dành cho Lễ tân, Quản lý và Kế toán."
          style={{ marginBottom: 16 }}
        />
      )}

      <Card
        size="small"
        style={{
          marginBottom: 16,
          borderRadius: 8,
          border: '1px solid #e2e8f0',
        }}
      >
        <Row gutter={[10, 10]} align="middle">
          <ResponsiveFilters
            activeCount={
              [floorFilter, roomTypeFilter, statusFilter].filter(
                (value) => value !== 'ALL',
              ).length
            }
            onReset={resetFilters}
          >
            <Col xs={24} sm={12} md={8} lg={5}>
              <Select
                style={{ width: '100%' }}
                value={floorFilter}
                onChange={(val) => {
                  setFloorFilter(val);
                  setRoomPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả các tầng' },
                  ...floors.map((f) => ({ value: f, label: `Tầng ${f}` })),
                ]}
              />
            </Col>

            <Col xs={24} sm={12} md={8} lg={6}>
              <Select
                style={{ width: '100%' }}
                value={roomTypeFilter}
                onChange={(val) => {
                  setRoomTypeFilter(val);
                  setRoomPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả hạng phòng' },
                  ...roomTypesList.map((rt) => ({
                    value: String(rt.id),
                    label: `${rt.name} (${rt.code})`,
                  })),
                ]}
              />
            </Col>

            <Col xs={24} sm={12} md={8} lg={5}>
              <Select
                style={{ width: '100%' }}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setRoomPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'READY', label: '● Sẵn sàng' },
                  { value: 'DIRTY', label: '● Chờ dọn' },
                  { value: 'MAINTENANCE', label: '● Đang bảo trì' },
                ]}
              />
            </Col>
          </ResponsiveFilters>
          <Col
            xs={24}
            sm={12}
            md={24}
            lg={8}
            style={{ textAlign: screens.lg ? 'right' : 'left' }}
          >
            <Space size={6} wrap>
              <Tag color="success">● Có khách</Tag>
              <Tag color="warning">● Chờ trả / Quá hạn</Tag>
              <Tag color="error">● Khóa bảo trì</Tag>
              <Tag color="cyan">● Sẵn sàng</Tag>
              <Tag color="default">○ Trống</Tag>
            </Space>
          </Col>
        </Row>
      </Card>

      <RoomMatrixGrid
        today={today}
        isMd={screens.md}
        isXl={screens.xl}
        isError={matrixQueries.some((query) => query.isError)}
        isPending={matrixQueries.some((query) => query.isPending)}
        filteredCount={filteredRooms.length}
        visibleRooms={visibleRooms}
        dateColumns={dateColumns}
        roomTypeMap={roomTypeMap}
        roomBlocks={roomBlocks}
        roomStays={roomStays}
        onRefresh={refresh}
        onSelectCell={setSelectedCell}
      />

      {filteredRooms.length > ROOMS_PER_PAGE &&
        matrixQueries.every((query) => query.isSuccess) && (
          <Pagination
            style={{ marginBottom: 20 }}
            current={currentPage}
            total={filteredRooms.length}
            pageSize={ROOMS_PER_PAGE}
            showSizeChanger={false}
            onChange={setRoomPage}
            showTotal={(count) => `${count} phòng`}
          />
        )}

      {canReadStays && (
        <UnassignedReservationsPanel
          reservations={confirmedReservations}
          total={reservationTotal}
          page={reservationPage}
          isError={reservationsQuery.isError}
          isPending={reservationsQuery.isPending}
          onPageChange={setReservationPage}
          onRetry={() => void reservationsQuery.refetch()}
        />
      )}

      <RoomMatrixDetailDrawer
        selectedCell={selectedCell}
        today={today}
        timezone={timezone}
        isXs={screens.xs}
        roomTypeMap={roomTypeMap}
        onClose={closeDetail}
      />
    </div>
  );
};
