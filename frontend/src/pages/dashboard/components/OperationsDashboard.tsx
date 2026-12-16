import React, { useCallback, useMemo } from 'react';
import { Button, Card, Col, Grid, Row, Spin, Typography } from 'antd';
import { SyncOutlined, ToolOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { reportsApi } from '../../../api/reports.api.ts';
import { DashboardHeader } from './DashboardHeader.tsx';
import { DashboardKpiCard } from './DashboardKpiCard.tsx';

const { Title, Paragraph } = Typography;

export interface OperationsDashboardProps {
  hotelDate: string;
  mode: 'housekeeping' | 'technician';
}

export const OperationsDashboard: React.FC<OperationsDashboardProps> = ({
  hotelDate,
  mode,
}) => {
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();

  const thirtyDaysAgoStr = useMemo(
    () => dayjs(hotelDate).subtract(30, 'day').format('YYYY-MM-DD'),
    [hotelDate],
  );

  const {
    data: operationsRes,
    isLoading: isOpsLoading,
    refetch: refetchOperations,
  } = useQuery({
    queryKey: ['dashboard-operations', thirtyDaysAgoStr, hotelDate],
    queryFn: () =>
      reportsApi.getOperations({
        startDate: thirtyDaysAgoStr,
        endDate: hotelDate,
      }),
    staleTime: 60000,
  });

  const handleRefresh = useCallback(() => {
    void refetchOperations();
  }, [refetchOperations]);

  const labelFontSize = screens.xs ? 11 : 12;
  const titleLevel = screens.xs ? 4 : 3;

  const isHousekeeping = mode === 'housekeeping';
  const hkSnapshot = operationsRes?.data?.housekeeping?.snapshot;
  const mtSnapshot = operationsRes?.data?.maintenance?.snapshot;

  const kpis = isHousekeeping
    ? [
        { label: 'Cần dọn', value: hkSnapshot?.dirtyRooms ?? '-', color: '#cf1322' },
        { label: 'Đang làm vệ sinh', value: hkSnapshot?.cleaningRooms ?? '-', color: '#096dd9' },
        { label: 'Chờ kiểm tra', value: hkSnapshot?.roomsAwaitingInspection ?? '-', color: '#722ed1' },
        { label: 'Sẵn sàng', value: hkSnapshot?.readyRooms ?? '-', color: '#389e0d' },
      ]
    : [
        { label: 'Phòng đang bảo trì', value: mtSnapshot?.roomsUnderMaintenance ?? '-', color: '#cf1322' },
        { label: 'Sự cố mới báo', value: mtSnapshot?.openMaintenanceTickets ?? '-', color: '#d46b08' },
        { label: 'Đang xử lý', value: mtSnapshot?.inProgressMaintenanceTickets ?? '-', color: '#096dd9' },
        { label: 'Lệnh khóa phòng', value: mtSnapshot?.activeMaintenanceBlocks ?? '-', color: '#722ed1' },
      ];

  return (
    <>
      <DashboardHeader onRefresh={handleRefresh} />

      <Spin spinning={isOpsLoading}>
        <Row
          gutter={[12, 12]}
          className="pms-kpi-row"
          style={{ marginBottom: 20 }}
        >
          {kpis.map((item) => (
            <Col key={item.label} xs={12} sm={12} md={6}>
              <DashboardKpiCard
                label={item.label}
                value={item.value}
                color={item.color}
                labelFontSize={labelFontSize}
                titleLevel={titleLevel}
              />
            </Col>
          ))}
        </Row>

        <Card
          style={{
            borderRadius: 8,
            border: '1px solid #e2e8f0',
            textAlign: 'center',
            padding: screens.xs ? '20px 12px' : '30px 0',
          }}
        >
          {isHousekeeping ? (
            <>
              <Title level={5}>Bảng Công Việc Buồng Phòng</Title>
              <Paragraph type="secondary">
                Xem chi tiết hàng đợi phòng bẩn, nhận nhiệm vụ và báo hoàn thành
                trên bảng tiến độ Buồng phòng.
              </Paragraph>
              <Button
                type="primary"
                icon={<SyncOutlined />}
                style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
                onClick={() => navigate('/housekeeping')}
              >
                Chuyển đến Bảng Buồng phòng
              </Button>
            </>
          ) : (
            <>
              <Title level={5}>Hệ Thống Bảo Trì Kỹ Thuật</Title>
              <Paragraph type="secondary">
                Xem các phiếu sự cố được phân công, cập nhật tiến độ khắc phục và
                báo cáo sự cố phát sinh.
              </Paragraph>
              <Button
                type="primary"
                icon={<ToolOutlined />}
                style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
                onClick={() => navigate('/maintenance')}
              >
                Chuyển đến Quản Lý Bảo Trì
              </Button>
            </>
          )}
        </Card>
      </Spin>
    </>
  );
};

export default OperationsDashboard;
