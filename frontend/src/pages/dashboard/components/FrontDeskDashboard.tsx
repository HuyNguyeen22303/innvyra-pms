import React from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Grid,
  Row,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { HomeOutlined } from '@ant-design/icons';
import { formatVnd } from '../../../utils/currency.ts';
import { RoomSchedule, TodayTasks } from '../FrontDeskOverview.tsx';
import { useFrontDeskDashboard } from '../hooks/useFrontDeskDashboard.ts';
import { DashboardHeader } from './DashboardHeader.tsx';
import { DashboardKpiCard } from './DashboardKpiCard.tsx';
import { FrontDeskTablesCard } from './FrontDeskTablesCard.tsx';

const { Text } = Typography;

export interface FrontDeskDashboardProps {
  hotelDate: string;
}

export const FrontDeskDashboard: React.FC<FrontDeskDashboardProps> = ({
  hotelDate,
}) => {
  const screens = Grid.useBreakpoint();
  const {
    selectedDate,
    isSelectedDateToday,
    handleDateChange,
    todayDashboard,
    dashboard,
    dashboardData,
    dueStays,
    reportConfig,
    scheduleDays,
    schedule,
    refreshSchedule,
    arrivalsList,
    isArrivalsLoading,
    arrivalsError,
    arrivalsPage,
    setArrivalsPage,
    inHouseList,
    inHouseTotal,
    isInHouseLoading,
    inHouseError,
    inHousePage,
    setInHousePage,
    refreshAll,
  } = useFrontDeskDashboard(hotelDate);

  const financeTitleLevel = screens.xs ? 5 : 4;

  return (
    <>
      <DashboardHeader
        onRefresh={refreshAll}
        extra={
          <DatePicker
            aria-label="Ngày xem chi tiết vận hành"
            value={selectedDate}
            onChange={handleDateChange}
            format="DD/MM/YYYY"
            allowClear={false}
          />
        }
      />

      <TodayTasks
        date={hotelDate}
        snapshot={todayDashboard.isError ? undefined : todayDashboard.data?.data}
        snapshotPending={todayDashboard.isPending}
        snapshotFailed={todayDashboard.isError}
        stays={dueStays.data?.data.items ?? []}
        stayTotal={
          dueStays.isError ? undefined : dueStays.data?.data.pagination.total
        }
        staysFailed={dueStays.isError}
        onRetrySnapshot={() => void todayDashboard.refetch()}
        onRetryStays={() => void dueStays.refetch()}
        schedule={
          <RoomSchedule
            todayDate={hotelDate}
            days={scheduleDays}
            series={schedule.data?.data.series}
            failed={reportConfig.isError || schedule.isError}
            onRetry={() => void refreshSchedule()}
          />
        }
      />

      {!isSelectedDateToday && (
        <Alert
          type="info"
          showIcon
          title={`Chi tiết ngày ${selectedDate.format('DD/MM/YYYY')}`}
          description={
            <>
              <div>
                Danh sách khách đến và số liệu tài chính bên dưới theo ngày được
                chọn. Việc hôm nay và danh sách đang lưu trú theo ngày hiện tại
                của khách sạn.
              </div>
              {dashboardData && (
                <div>
                  Chờ nhận {dashboardData.reservations.expectedArrivals} phòng
                  {' · '}
                  Dự kiến trả {dashboardData.reservations.expectedDepartures}{' '}
                  phòng
                </div>
              )}
            </>
          }
          style={{ marginBottom: 16 }}
        />
      )}

      {!isSelectedDateToday && dashboard.isError && (
        <Alert
          type="error"
          title="Chưa tải được số liệu ngày đã chọn"
          showIcon
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => void dashboard.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {dashboard.isLoading ? (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin
            size="large"
            description="Đang tải dữ liệu vận hành từ máy chủ..."
          />
        </div>
      ) : (
        <>
          {dashboardData?.rooms && (
            <Card
              size="small"
              style={{
                marginBottom: 20,
                borderRadius: 8,
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
              }}
              styles={{ body: { padding: screens.xs ? '10px 12px' : undefined } }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <Space size={6}>
                  <HomeOutlined style={{ color: '#1b4d3e' }} />
                  <Text strong style={{ fontSize: 13, color: '#334155' }}>
                    Hiện trạng buồng phòng & kỹ thuật:
                  </Text>
                </Space>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <Tooltip title="Phòng trống (Không có khách lưu trú). Lưu ý: phòng trống có thể đang bẩn hoặc đang bảo trì nên chưa chắc bán được ngay.">
                    <Tag color="cyan">
                      <strong>Trống:</strong> {dashboardData.rooms.vacant ?? '-'}
                    </Tag>
                  </Tooltip>
                  <Tag color="green">
                    <strong>Đang có khách:</strong> {dashboardData.rooms.occupied}
                  </Tag>
                  <Tag color="processing">
                    <strong>Đang dọn:</strong>{' '}
                    {dashboardData.rooms.cleaning ?? '-'}
                  </Tag>
                  <Tag color="purple">
                    <strong>Chờ duyệt:</strong>{' '}
                    {dashboardData.rooms.awaitingInspection ?? '-'}
                  </Tag>
                  <Tag color="volcano">
                    <strong>Bảo trì:</strong>{' '}
                    {dashboardData.rooms.underMaintenance ?? '-'}
                  </Tag>
                  <Tag color="default">
                    <strong>Ngừng PV:</strong>{' '}
                    {dashboardData.rooms.outOfService ?? '-'}
                  </Tag>
                </div>
              </div>
            </Card>
          )}

          {dashboardData?.finance && (
            <Row
              gutter={[12, 12]}
              className="pms-kpi-row"
              style={{ marginBottom: 20 }}
            >
              <Col xs={12} sm={12} lg={6}>
                <DashboardKpiCard
                  label="Thực thu trong ngày"
                  value={formatVnd(dashboardData.finance.netCashCollected)}
                  color="#15803d"
                  labelFontSize={11}
                  titleLevel={financeTitleLevel}
                  valueMarginTop={4}
                />
              </Col>
              <Col xs={12} sm={12} lg={6}>
                <DashboardKpiCard
                  label="Thu tiền mặt"
                  value={formatVnd(dashboardData.finance.cashPayments)}
                  color="#1b4d3e"
                  labelFontSize={11}
                  titleLevel={financeTitleLevel}
                  valueMarginTop={4}
                />
              </Col>
              <Col xs={12} sm={12} lg={6}>
                <DashboardKpiCard
                  label="Thu chuyển khoản"
                  value={formatVnd(dashboardData.finance.bankTransferPayments)}
                  color="#096dd9"
                  labelFontSize={11}
                  titleLevel={financeTitleLevel}
                  valueMarginTop={4}
                />
              </Col>
              <Col xs={12} sm={12} lg={6}>
                <DashboardKpiCard
                  label="Dư nợ Folio chưa thu"
                  value={formatVnd(dashboardData.finance.outstandingBalance)}
                  color="#cf1322"
                  labelFontSize={11}
                  titleLevel={financeTitleLevel}
                  valueMarginTop={4}
                />
              </Col>
            </Row>
          )}

          <FrontDeskTablesCard
            isXs={screens.xs}
            arrivalsList={arrivalsList}
            isArrivalsLoading={isArrivalsLoading}
            arrivalsError={arrivalsError}
            arrivalsPage={arrivalsPage}
            onArrivalsPageChange={setArrivalsPage}
            inHouseList={inHouseList}
            inHouseTotal={inHouseTotal}
            isInHouseLoading={isInHouseLoading}
            inHouseError={inHouseError}
            inHousePage={inHousePage}
            onInHousePageChange={setInHousePage}
          />
        </>
      )}
    </>
  );
};

export default FrontDeskDashboard;
