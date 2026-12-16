import React, { useMemo } from 'react';
import {
  Alert,
  Button,
  Card,
  Grid,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  EyeOutlined,
  FileTextOutlined,
  LockOutlined,
  ReloadOutlined,
  SearchOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type {
  ReservationStatus,
  ReservationSummaryItem,
} from '../../../types/reservations.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';
import {
  FOLIO_RESERVATION_STATUS_OPTIONS,
  type FolioListStatus,
} from '../hooks/useFolioQueries.ts';

const { Text } = Typography;

function renderReservationStatusTag(status: ReservationStatus) {
  switch (status) {
    case 'CHECKED_IN':
      return <Tag color="success">Đang lưu trú</Tag>;
    case 'PARTIALLY_CHECKED_IN':
      return <Tag color="processing">Nhận phòng một phần</Tag>;
    case 'CONFIRMED':
      return <Tag color="blue">Đã xác nhận</Tag>;
    case 'CHECKED_OUT':
      return <Tag color="default">Đã trả phòng</Tag>;
    case 'CANCELLED':
      return <Tag color="error">Đã hủy</Tag>;
    case 'NO_SHOW':
      return <Tag color="warning">Không đến (No-show)</Tag>;
    default:
      return <Tag>{status}</Tag>;
  }
}

export interface FolioReservationListProps {
  isAccountant: boolean;
  reservations: ReservationSummaryItem[];
  total: number;
  page: number;
  pageSize: number;
  search: string;
  statusFilter: ReservationStatus | undefined;
  isLoading: boolean;
  folioStatusMap: Map<string, FolioListStatus>;
  isSummariesError: boolean;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (status: ReservationStatus | undefined) => void;
  onPageChange: (page: number, pageSize: number) => void;
  onRefresh: () => void;
  onRetrySummaries: () => void;
  onSelectReservation: (reservationId: string) => void;
}

export const FolioReservationList: React.FC<FolioReservationListProps> =
  React.memo(
    ({
      isAccountant,
      reservations,
      total,
      page,
      pageSize,
      search,
      statusFilter,
      isLoading,
      folioStatusMap,
      isSummariesError,
      onSearchChange,
      onStatusFilterChange,
      onPageChange,
      onRefresh,
      onRetrySummaries,
      onSelectReservation,
    }) => {
      const screens = Grid.useBreakpoint();

      const columns = useMemo<ColumnsType<ReservationSummaryItem>>(
        () => [
          {
            title: 'Mã đơn',
            dataIndex: 'id',
            key: 'id',
            width: 190,
            render: (id: string, record) => (
              <div style={{ minWidth: 0 }}>
                <Text
                  strong
                  style={{
                    color: '#1b4d3e',
                    fontFamily: 'monospace',
                    fontSize: 13,
                  }}
                >
                  #{id}
                </Text>
                <Text
                  ellipsis={{ tooltip: record.confirmationCode }}
                  copyable={{
                    text: record.confirmationCode,
                    tooltips: ['Sao chép mã đơn', 'Đã sao chép'],
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    fontSize: 11,
                    color: '#8c8c8c',
                  }}
                >
                  {record.confirmationCode}
                </Text>
              </div>
            ),
          },
          {
            title: 'Khách hàng',
            key: 'bookerGuest',
            width: 200,
            render: (_, record) => (
              <div style={{ whiteSpace: 'nowrap' }}>
                <Text strong>
                  {record.bookerGuest?.fullName || 'Khách đặt'}
                </Text>
                <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                  Nguồn: {record.bookingSource}
                </div>
              </div>
            ),
          },
          {
            title: 'Thời gian lưu trú',
            key: 'stayDates',
            width: 220,
            render: (_, record) => (
              <div style={{ whiteSpace: 'nowrap' }}>
                <span>
                  {dayjs(record.checkInDate).format('DD/MM/YYYY')} ➔{' '}
                  {dayjs(record.checkOutDate).format('DD/MM/YYYY')}
                </span>
                <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                  {record.totalNights} đêm • {record.totalRooms} phòng
                </div>
              </div>
            ),
          },
          {
            title: 'Tổng dự tính',
            dataIndex: 'totalAmount',
            key: 'totalAmount',
            width: 140,
            render: (amount: string) => (
              <Text strong style={{ color: '#1b4d3e', whiteSpace: 'nowrap' }}>
                {formatVND(amount)}
              </Text>
            ),
          },
          {
            title: 'Trạng thái Đặt phòng',
            dataIndex: 'status',
            key: 'status',
            width: 170,
            render: (status: ReservationStatus) => (
              <div style={{ whiteSpace: 'nowrap' }}>
                {renderReservationStatusTag(status)}
              </div>
            ),
          },
          {
            title: 'Sổ công nợ Folio',
            key: 'folioStatus',
            width: 180,
            render: (_, record) => {
              const info = folioStatusMap.get(String(record.id));
              if (!info || info.status === 'LOADING') {
                return (
                  <Tag style={{ whiteSpace: 'nowrap' }}>Đang kiểm tra...</Tag>
                );
              }
              if (info.status === 'CLOSED') {
                return (
                  <div style={{ whiteSpace: 'nowrap' }}>
                    <Tag
                      icon={<LockOutlined />}
                      style={{
                        fontWeight: 600,
                        background: '#f5f5f5',
                        color: '#595959',
                        borderColor: '#d9d9d9',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ĐÃ QUYẾT TOÁN
                    </Tag>
                    {info.closedAt && (
                      <div
                        style={{
                          fontSize: 11,
                          color: '#8c8c8c',
                          marginTop: 2,
                        }}
                      >
                        {dayjs(info.closedAt).format('DD/MM/YYYY HH:mm')}
                      </div>
                    )}
                  </div>
                );
              }
              if (info.status === 'OPEN') {
                return (
                  <div style={{ whiteSpace: 'nowrap' }}>
                    <Tag
                      icon={<UnlockOutlined />}
                      color="success"
                      style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                    >
                      ĐANG MỞ
                    </Tag>
                    {info.outstandingBalance && (
                      <div
                        style={{
                          fontSize: 11,
                          color:
                            Number(info.outstandingBalance) > 0
                              ? '#cf1322'
                              : '#389e0d',
                          marginTop: 2,
                          fontWeight: 500,
                        }}
                      >
                        Dư nợ: {formatVND(info.outstandingBalance)}
                      </div>
                    )}
                  </div>
                );
              }
              if (info.status === 'NOT_OPENED') {
                return (
                  <Tag
                    color="warning"
                    style={{ fontStyle: 'italic', whiteSpace: 'nowrap' }}
                  >
                    Chưa mở Folio
                  </Tag>
                );
              }
              return <Tag color="default">—</Tag>;
            },
          },
          {
            title: 'Thao tác',
            key: 'actions',
            width: 130,
            fixed: screens.xs ? false : 'right',
            render: (_, record) => {
              const info = folioStatusMap.get(String(record.id));
              const isClosed = info?.status === 'CLOSED';
              const isNotOpened = info?.status === 'NOT_OPENED';

              return (
                <Button
                  type="primary"
                  size="small"
                  icon={
                    isClosed ? (
                      <LockOutlined />
                    ) : isNotOpened ? (
                      <UnlockOutlined />
                    ) : (
                      <EyeOutlined />
                    )
                  }
                  style={{
                    background: isClosed
                      ? '#595959'
                      : isNotOpened
                        ? '#fa8c16'
                        : '#1b4d3e',
                    borderColor: isClosed
                      ? '#595959'
                      : isNotOpened
                        ? '#fa8c16'
                        : '#1b4d3e',
                  }}
                  onClick={() => onSelectReservation(String(record.id))}
                >
                  {isClosed
                    ? 'Xem (Đã đóng)'
                    : isNotOpened
                      ? 'Mở Folio'
                      : 'Xem Folio'}
                </Button>
              );
            },
          },
        ],
        [folioStatusMap, onSelectReservation, screens.xs],
      );

      return (
        <Card
          title={
            <Space>
              <FileTextOutlined style={{ color: '#1b4d3e' }} />
              <span>
                Danh sách Đơn đặt phòng — Chọn đơn để quản lý Sổ công nợ Folio
              </span>
            </Space>
          }
          style={{ borderRadius: 8, boxShadow: '0 2px 6px rgba(0,0,0,0.05)' }}
          extra={
            <Space wrap>
              <Select<ReservationStatus | 'ALL' | undefined>
                placeholder="Lọc trạng thái..."
                allowClear
                style={{ width: 190 }}
                value={statusFilter}
                onChange={(val) =>
                  onStatusFilterChange(!val || val === 'ALL' ? undefined : val)
                }
                options={FOLIO_RESERVATION_STATUS_OPTIONS}
              />
              <DebouncedSearchInput
                placeholder={
                  isAccountant ? 'Tìm mã đơn...' : 'Tìm mã đơn, tên khách...'
                }
                prefix={<SearchOutlined />}
                style={{ width: 220 }}
                value={search}
                onChange={onSearchChange}
                onPressEnter={() => onPageChange(1, pageSize)}
                allowClear
              />
              <Button icon={<ReloadOutlined />} onClick={onRefresh}>
                Làm mới
              </Button>
            </Space>
          }
        >
          <Alert
            type="info"
            showIcon
            title="Quản lý Sổ công nợ Folio theo từng Đơn đặt phòng"
            description="Trong hệ thống khách sạn, mỗi đơn đặt phòng được liên kết trực tiếp với một Sổ công nợ Folio để theo dõi tiền phòng, phí dịch vụ, đặt cọc và thanh toán. Bấm nút 'Xem Folio' ở cột Thao tác trên từng dòng để kiểm tra chi tiết hoặc mở Folio mới."
            style={{ marginBottom: 16 }}
          />

          {isSummariesError && (
            <Alert
              title="Chưa tải được trạng thái Folio"
              type="error"
              showIcon
              action={<Button onClick={onRetrySummaries}>Thử lại</Button>}
            />
          )}
          <Table
            columns={columns}
            dataSource={reservations}
            rowKey="id"
            loading={isLoading}
            tableLayout="fixed"
            scroll={{ x: 1230 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              pageSizeOptions: ['10', '20', '50'],
              onChange: onPageChange,
              showTotal: (tot) => `Tổng cộng ${tot} đơn đặt phòng`,
            }}
          />
        </Card>
      );
    },
  );
