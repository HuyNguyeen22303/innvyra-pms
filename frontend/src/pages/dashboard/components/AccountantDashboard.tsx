import React, { useCallback, useMemo } from 'react';
import { Button, Card, Col, Row, Space, Spin, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DollarOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { reportsApi } from '../../../api/reports.api.ts';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { OutstandingItem } from '../../../types/reports.types.ts';
import { formatVnd } from '../../../utils/currency.ts';
import { SupplyCashSummary } from '../../reports/components/SupplyCashSummary.tsx';
import { DashboardHeader } from './DashboardHeader.tsx';
import { DashboardKpiCard } from './DashboardKpiCard.tsx';

const { Text } = Typography;

export interface AccountantDashboardProps {
  hotelDate: string;
}

export const AccountantDashboard: React.FC<AccountantDashboardProps> = ({
  hotelDate,
}) => {
  const navigate = useNavigate();
  const thirtyDaysAgoStr = useMemo(
    () => dayjs(hotelDate).subtract(30, 'day').format('YYYY-MM-DD'),
    [hotelDate],
  );

  const {
    data: accountantRevRes,
    isLoading: isAccRevLoading,
    refetch: refetchRevenue,
  } = useQuery({
    queryKey: ['dashboard-accountant-revenue', thirtyDaysAgoStr, hotelDate],
    queryFn: () =>
      reportsApi.getRevenue({
        startDate: thirtyDaysAgoStr,
        endDate: hotelDate,
      }),
    staleTime: 60000,
  });

  const {
    data: accountantOutRes,
    isLoading: isAccOutLoading,
    refetch: refetchOutstanding,
  } = useQuery({
    queryKey: ['dashboard-accountant-outstanding', thirtyDaysAgoStr, hotelDate],
    queryFn: () =>
      reportsApi.getOutstanding({
        startDate: thirtyDaysAgoStr,
        endDate: hotelDate,
        limit: 10,
      }),
    staleTime: 60000,
  });

  const handleRefresh = useCallback(() => {
    void Promise.all([refetchRevenue(), refetchOutstanding()]);
  }, [refetchOutstanding, refetchRevenue]);

  const outstandingColumns = useMemo<ColumnsType<OutstandingItem>>(
    () => [
      {
        title: 'Mã Sổ Folio',
        dataIndex: 'folioId',
        key: 'folioId',
        render: (id: string) => <Tag color="blue">Folio #{id}</Tag>,
      },
      {
        title: 'Số dư công nợ',
        dataIndex: 'outstandingBalance',
        key: 'balance',
        render: (b: string) => {
          const num = parseFloat(b);
          return (
            <Text strong style={{ color: num > 0 ? '#cf1322' : '#389e0d' }}>
              {formatVnd(b)}
            </Text>
          );
        },
      },
      {
        title: 'Thao tác',
        key: 'action',
        render: (_, record) => (
          <Button
            size="small"
            onClick={() => navigate(`/folios?folioId=${record.folioId}`)}
          >
            Xử lý
          </Button>
        ),
      },
    ],
    [navigate],
  );

  return (
    <>
      <DashboardHeader onRefresh={handleRefresh} />

      <Spin spinning={isAccRevLoading || isAccOutLoading}>
        <Row
          gutter={[16, 16]}
          className="pms-kpi-row"
          style={{ marginBottom: 20 }}
        >
          <Col xs={24} sm={8} md={8}>
            <DashboardKpiCard
              label="Doanh số phòng ghi nợ (30 ngày)"
              value={formatVnd(accountantRevRes?.data?.summary?.roomCharges)}
              color="#1b4d3e"
              titleLevel={3}
              uppercaseLabel
            />
          </Col>

          <Col xs={24} sm={8} md={8}>
            <DashboardKpiCard
              label="Thực thu tiền mặt & chuyển khoản"
              value={formatVnd(
                accountantRevRes?.data?.summary?.netCashCollected,
              )}
              color="#15803d"
              titleLevel={3}
              uppercaseLabel
            />
          </Col>

          <Col xs={24} sm={8} md={8}>
            <DashboardKpiCard
              label="Tổng dư nợ chưa quyết toán"
              value={formatVnd(
                accountantRevRes?.data?.balance?.outstandingBalance,
              )}
              color="#cf1322"
              titleLevel={3}
              uppercaseLabel
            />
          </Col>
        </Row>

        <SupplyCashSummary
          paid={accountantRevRes?.data?.summary?.netSupplierPaid}
          net={accountantRevRes?.data?.summary?.netCashAfterSupplies}
          label="30 ngày"
        />

        <Card
          title={
            <Space>
              <DollarOutlined style={{ color: '#1b4d3e' }} />
              <span>Danh sách Sổ Folio cần quyết toán</span>
            </Space>
          }
          extra={
            <Button type="link" onClick={() => navigate('/folios')}>
              Đến trang Thu ngân / Folio ➔
            </Button>
          }
          style={{ borderRadius: 8, border: '1px solid #e2e8f0' }}
        >
          <Table
            dataSource={accountantOutRes?.data?.items || []}
            rowKey="folioId"
            loading={isAccOutLoading}
            pagination={false}
            size="small"
            scroll={{ x: 500 }}
            columns={outstandingColumns}
          />
        </Card>
      </Spin>
    </>
  );
};

export default AccountantDashboard;
