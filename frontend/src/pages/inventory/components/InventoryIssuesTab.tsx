import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Button, Card, Grid, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Dayjs } from 'dayjs';
import { inventoryApi } from '../../../api/inventory.api.ts';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveRangePicker as RangePicker } from '../../../components/responsive/ResponsiveRangePicker.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { useHotelClock } from '../../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../../store/authStore.ts';
import type { StockIssueView } from '../../../types/inventory.types.ts';
import { formatHotelDate } from '../../../utils/hotelDate.ts';
import { CreateStockIssueModal } from './CreateStockIssueModal.tsx';
import { IssueDetailModal } from './IssueDetailModal.tsx';

const { Text, Paragraph } = Typography;

export const InventoryIssuesTab: React.FC = () => {
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();
  const hotelDate = useHotelClock()?.date;
  const canCreate = ['ADMIN', 'MANAGER', 'HOUSEKEEPING', 'TECHNICIAN'].includes(
    user?.role || '',
  );

  const [departmentFilter, setDepartmentFilter] = useState<string | undefined>(
    undefined,
  );
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const [selectedIssue, setSelectedIssue] = useState<StockIssueView | null>(
    null,
  );
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createSessionKey, setCreateSessionKey] = useState(0);

  const startDate = dateRange?.[0]
    ? dateRange[0].format('YYYY-MM-DD')
    : undefined;
  const endDate = dateRange?.[1]
    ? dateRange[1].format('YYYY-MM-DD')
    : undefined;

  const {
    data: issuesRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'inventory',
      'issues',
      page,
      pageSize,
      departmentFilter,
      startDate,
      endDate,
    ],
    queryFn: () =>
      inventoryApi.getIssues({
        page,
        limit: pageSize,
        department: departmentFilter || undefined,
        startDate,
        endDate,
      }),
    placeholderData: keepPreviousData,
  });

  const issueList = issuesRes?.data?.items || [];
  const total = issuesRes?.data?.pagination?.total || 0;
  const deferredIssueList = useDeferredValue(issueList);
  const tableIssueList =
    deferredIssueList.length > 0 ? deferredIssueList : issueList;

  const handleOpenCreate = useCallback(() => {
    setCreateSessionKey((k) => k + 1);
    setIsCreateOpen(true);
  }, []);

  const handleCloseCreate = useCallback(() => {
    setIsCreateOpen(false);
  }, []);

  const columns = useMemo<ColumnsType<StockIssueView>>(
    () => [
      {
        title: 'Mã số phiếu',
        dataIndex: 'issueNumber',
        key: 'issueNumber',
        width: 160,
        render: (num: string) => (
          <Text strong copyable style={{ whiteSpace: 'nowrap' }}>
            {num}
          </Text>
        ),
      },
      {
        title: 'Ngày xuất kho',
        dataIndex: 'issueDate',
        key: 'issueDate',
        width: 130,
        render: (date: string) => (
          <span style={{ whiteSpace: 'nowrap' }}>
            {formatHotelDate(date, user?.hotel?.timezone)}
          </span>
        ),
      },
      {
        title: 'Bộ phận nhận',
        dataIndex: 'department',
        key: 'department',
        width: 180,
        render: (dept: string) => (
          <Tag color="purple" style={{ whiteSpace: 'nowrap' }}>
            {dept}
          </Tag>
        ),
      },
      {
        title: 'Mục đích sử dụng',
        dataIndex: 'purpose',
        key: 'purpose',
        width: 240,
        render: (purpose?: string | null) => (
          <Paragraph
            ellipsis={{ rows: 2, tooltip: purpose ?? undefined }}
            style={{ margin: 0, color: '#475569' }}
          >
            {purpose || '-'}
          </Paragraph>
        ),
      },
      {
        title: 'Mặt hàng',
        key: 'itemsCount',
        width: 110,
        align: 'center',
        render: (_, record) => (
          <Tag color="orange" style={{ whiteSpace: 'nowrap' }}>
            {record.items?.length || 0} mặt hàng
          </Tag>
        ),
      },
      {
        title: 'Người xuất',
        key: 'creator',
        width: 140,
        render: (_, record) => (
          <span style={{ whiteSpace: 'nowrap' }}>
            {record.creator?.fullName || record.creator?.username || '-'}
          </span>
        ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 90,
        align: 'center',
        fixed: screens.xs ? false : 'right',
        render: (_, record) => (
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            style={{ whiteSpace: 'nowrap' }}
            onClick={() => {
              setSelectedIssue(record);
              setIsDetailOpen(true);
            }}
          >
            Chi tiết
          </Button>
        ),
      },
    ],
    [screens.xs, user?.hotel?.timezone],
  );

  return (
    <div>
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap size={10}>
            <DebouncedSearchInput
              placeholder="Lọc theo phòng ban nhận..."
              value={departmentFilter}
              onChange={(val) => {
                setDepartmentFilter(val);
                setPage(1);
              }}
              style={{ width: 220 }}
              allowClear
            />

            <ResponsiveFilters
              activeCount={Number(Boolean(dateRange))}
              onReset={() => {
                setDateRange(null);
                setPage(1);
              }}
            >
              <RangePicker
                value={dateRange}
                onChange={(dates) => {
                  setDateRange(dates);
                  setPage(1);
                }}
                format="DD/MM/YYYY"
                placeholder={['Từ ngày', 'Đến ngày']}
                style={{ width: 250 }}
              />

              <Button icon={<ReloadOutlined />} onClick={() => refetch()}>
                Làm mới
              </Button>
            </ResponsiveFilters>
          </Space>

          {canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
            >
              Lập phiếu xuất kho
            </Button>
          )}
        </Space>
      </Card>

      <Table<StockIssueView>
        columns={columns}
        dataSource={tableIssueList}
        rowKey="id"
        loading={isLoading}
        scroll={{ x: 1080 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50'],
          onChange: (newPage, newPageSize) => {
            setPage(newPage);
            setPageSize(newPageSize);
          },
          showTotal: (totalCount) => `Tổng số: ${totalCount} phiếu xuất`,
        }}
        bordered
      />

      <IssueDetailModal
        open={isDetailOpen}
        issue={selectedIssue}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedIssue(null);
        }}
      />

      <CreateStockIssueModal
        key={createSessionKey}
        open={isCreateOpen}
        canCreate={canCreate}
        hotelDate={hotelDate}
        onClose={handleCloseCreate}
      />
    </div>
  );
};
