import React, { useCallback, useMemo, useState } from 'react';
import { Button, Card, Grid, Space, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import type { Dayjs } from 'dayjs';
import { inventoryApi } from '../../../api/inventory.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveRangePicker as RangePicker } from '../../../components/responsive/ResponsiveRangePicker.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { useHotelClock } from '../../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../../store/authStore.ts';
import type { StockReceiptView } from '../../../types/inventory.types.ts';
import { formatHotelDate } from '../../../utils/hotelDate.ts';
import { CreateStockReceiptModal } from './CreateStockReceiptModal.tsx';
import { ReceiptDetailModal } from './ReceiptDetailModal.tsx';

const { Text, Paragraph } = Typography;

export const InventoryReceiptsTab: React.FC = () => {
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();
  const hotelDate = useHotelClock()?.date;
  const canCreate = ['ADMIN', 'MANAGER'].includes(user?.role || '');

  const [supplierFilter, setSupplierFilter] = useState<string | undefined>(
    undefined,
  );
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  const [selectedReceipt, setSelectedReceipt] =
    useState<StockReceiptView | null>(null);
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
    data: receiptsRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'inventory',
      'receipts',
      page,
      pageSize,
      supplierFilter,
      startDate,
      endDate,
    ],
    queryFn: () =>
      inventoryApi.getReceipts({
        page,
        limit: pageSize,
        supplierId: supplierFilter || undefined,
        startDate,
        endDate,
      }),
  });

  const receiptList = receiptsRes?.data?.items || [];
  const total = receiptsRes?.data?.pagination?.total || 0;

  const handleOpenCreate = useCallback(() => {
    setCreateSessionKey((k) => k + 1);
    setIsCreateOpen(true);
  }, []);

  const handleCloseCreate = useCallback(() => {
    setIsCreateOpen(false);
  }, []);

  const columns = useMemo<ColumnsType<StockReceiptView>>(
    () => [
      {
        title: 'Mã số phiếu',
        dataIndex: 'receiptNumber',
        key: 'receiptNumber',
        width: 160,
        render: (num: string) => (
          <Text strong copyable style={{ whiteSpace: 'nowrap' }}>
            {num}
          </Text>
        ),
      },
      {
        title: 'Ngày nhập kho',
        dataIndex: 'receiptDate',
        key: 'receiptDate',
        width: 130,
        render: (date: string) => (
          <span style={{ whiteSpace: 'nowrap' }}>
            {formatHotelDate(date, user?.hotel?.timezone)}
          </span>
        ),
      },
      {
        title: 'Nhà cung cấp',
        dataIndex: ['supplier', 'name'],
        key: 'supplierName',
        width: 260,
        render: (name: string | undefined, record) =>
          record.supplier ? (
            <div>
              <Paragraph
                ellipsis={{ rows: 2, tooltip: name }}
                strong
                style={{ margin: 0, color: '#0f172a' }}
              >
                {name}
              </Paragraph>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {record.supplier.code}
              </Text>
            </div>
          ) : (
            <Text type="secondary">Nhập trực tiếp / Không NCC</Text>
          ),
      },
      {
        title: 'Tổng giá trị',
        dataIndex: 'totalAmount',
        key: 'totalAmount',
        width: 160,
        align: 'right',
        render: (amount: string) => (
          <Text strong style={{ color: '#1b4d3e', whiteSpace: 'nowrap' }}>
            {Number(amount).toLocaleString('vi-VN')} VNĐ
          </Text>
        ),
      },
      {
        title: 'Mặt hàng',
        key: 'itemsCount',
        width: 110,
        align: 'center',
        render: (_, record) => (
          <Tag color="blue" style={{ whiteSpace: 'nowrap' }}>
            {record.items?.length || 0} mặt hàng
          </Tag>
        ),
      },
      {
        title: 'Người lập',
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
              setSelectedReceipt(record);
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
          <ResponsiveFilters
            activeCount={
              Number(Boolean(supplierFilter)) + Number(Boolean(dateRange))
            }
            onReset={() => {
              setSupplierFilter(undefined);
              setDateRange(null);
              setPage(1);
            }}
          >
            <Space wrap size={10}>
              <PaginatedSelect
                placeholder="Lọc theo Nhà cung cấp"
                value={supplierFilter}
                onChange={(val) => {
                  setSupplierFilter(val);
                  setPage(1);
                }}
                style={{ width: 220 }}
                allowClear
                lookupKey={['inventory', 'suppliers', 'active']}
                loadPage={(params, signal) =>
                  inventoryApi.getSuppliers(
                    { ...params, isActive: true },
                    signal,
                  )
                }
                loadSelected={inventoryApi.getSupplierById}
                formatOption={(supplier) =>
                  `${supplier.name} (${supplier.code})`
                }
              />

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
            </Space>
          </ResponsiveFilters>
          {canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
            >
              Lập phiếu nhập kho
            </Button>
          )}
        </Space>
      </Card>

      <Table<StockReceiptView>
        columns={columns}
        dataSource={receiptList}
        rowKey="id"
        loading={isLoading}
        scroll={{ x: 1100 }}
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
          showTotal: (totalCount) => `Tổng số: ${totalCount} phiếu nhập`,
        }}
        bordered
      />

      <ReceiptDetailModal
        open={isDetailOpen}
        receipt={selectedReceipt}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedReceipt(null);
        }}
      />

      <CreateStockReceiptModal
        key={createSessionKey}
        open={isCreateOpen}
        hotelDate={hotelDate}
        onClose={handleCloseCreate}
      />
    </div>
  );
};
