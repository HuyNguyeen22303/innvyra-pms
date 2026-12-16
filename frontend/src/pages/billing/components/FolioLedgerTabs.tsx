import React, { useMemo } from 'react';
import { Button, Card, Grid, Space, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DollarOutlined,
  FileTextOutlined,
  PrinterOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { ResponsiveTabs as Tabs } from '../../../components/responsive/ResponsiveTabs.tsx';
import type {
  FolioDetailItem,
  FolioItemRecord,
  PaymentRecord,
} from '../../../types/billing.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';
import { useStaffDirectory } from '../../../utils/staffDirectory.ts';

const { Text } = Typography;

export interface FolioLedgerTabsProps {
  folio: FolioDetailItem;
  activeTab: string;
  onTabChange: (tab: string) => void;
  canSettleOrAdjust: boolean;
  folioItems: FolioItemRecord[];
  itemsTotal: number;
  itemsPage: number;
  isItemsLoading: boolean;
  onItemsPageChange: (page: number) => void;
  paymentList: PaymentRecord[];
  paymentsTotal: number;
  paymentsPage: number;
  isPaymentsLoading: boolean;
  onPaymentsPageChange: (page: number) => void;
  getAvailableRefund: (payment: PaymentRecord) => string;
  onPrintReceipt: (payment: PaymentRecord) => void;
  onOpenRefund: (payment: PaymentRecord) => void;
}

export const FolioLedgerTabs: React.FC<FolioLedgerTabsProps> = React.memo(
  ({
    folio,
    activeTab,
    onTabChange,
    canSettleOrAdjust,
    folioItems,
    itemsTotal,
    itemsPage,
    isItemsLoading,
    onItemsPageChange,
    paymentList,
    paymentsTotal,
    paymentsPage,
    isPaymentsLoading,
    onPaymentsPageChange,
    getAvailableRefund,
    onPrintReceipt,
    onOpenRefund,
  }) => {
    const screens = Grid.useBreakpoint();
    const { getStaff } = useStaffDirectory();

    const itemColumns = useMemo<ColumnsType<FolioItemRecord>>(
      () => [
        {
          title: 'Mã mục',
          dataIndex: 'id',
          key: 'id',
          width: 90,
          render: (id: string) => (
            <Text style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
              #{id}
            </Text>
          ),
        },
        {
          title: 'Thời gian',
          dataIndex: 'createdAt',
          key: 'createdAt',
          width: 150,
          render: (date: string) => (
            <span style={{ whiteSpace: 'nowrap' }}>
              {dayjs(date).format('DD/MM/YYYY HH:mm')}
            </span>
          ),
        },
        {
          title: 'Loại',
          dataIndex: 'entryType',
          key: 'entryType',
          width: 120,
          render: (type: string) => (
            <Tag
              color={type === 'DEBIT' ? 'volcano' : 'green'}
              style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
            >
              {type === 'DEBIT' ? 'Ghi nợ (+)' : 'Ghi có (-)'}
            </Tag>
          ),
        },
        {
          title: 'Nguồn phát sinh',
          dataIndex: 'sourceType',
          key: 'sourceType',
          width: 180,
          render: (source: string) => {
            switch (source) {
              case 'ROOM_NIGHT':
                return (
                  <Tag color="blue" style={{ whiteSpace: 'nowrap' }}>
                    Tiền phòng
                  </Tag>
                );
              case 'SERVICE_ORDER_ITEM':
                return (
                  <Tag color="purple" style={{ whiteSpace: 'nowrap' }}>
                    Dịch vụ
                  </Tag>
                );
              case 'MANUAL_ADJUSTMENT':
                return (
                  <Tag color="orange" style={{ whiteSpace: 'nowrap' }}>
                    Điều chỉnh thủ công
                  </Tag>
                );
              default:
                return <Tag style={{ whiteSpace: 'nowrap' }}>{source}</Tag>;
            }
          },
        },
        {
          title: 'Diễn giải chi tiết',
          dataIndex: 'description',
          key: 'description',
          width: 250,
          render: (desc: string) => (
            <Text style={{ whiteSpace: 'nowrap' }}>{desc}</Text>
          ),
        },
        {
          title: 'Số tiền',
          dataIndex: 'amount',
          key: 'amount',
          width: 150,
          align: 'right',
          render: (amt: string, record) => (
            <Text
              strong
              style={{
                fontSize: 14,
                whiteSpace: 'nowrap',
                color: record.entryType === 'DEBIT' ? '#cf1322' : '#389e0d',
              }}
            >
              {record.entryType === 'DEBIT'
                ? `+${formatVND(amt)}`
                : `-${formatVND(amt)}`}
            </Text>
          ),
        },
        {
          title: 'Người ghi',
          dataIndex: 'createdBy',
          key: 'createdBy',
          width: 180,
          render: (staffId: string) => {
            const staff = getStaff(staffId);
            return (
              <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                <Text strong>{staff.fullName}</Text>{' '}
                <Tag color={staff.color} style={{ fontSize: 10, margin: 0 }}>
                  {staff.roleTitle}
                </Tag>
              </span>
            );
          },
        },
      ],
      [getStaff],
    );

    const paymentColumns = useMemo<ColumnsType<PaymentRecord>>(
      () => [
        {
          title: 'Mã GD',
          dataIndex: 'id',
          key: 'id',
          width: 90,
          render: (id: string) => (
            <Text style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
              #{id}
            </Text>
          ),
        },
        {
          title: 'Thời gian',
          dataIndex: 'processedAt',
          key: 'processedAt',
          width: 150,
          render: (date: string) => (
            <span style={{ whiteSpace: 'nowrap' }}>
              {dayjs(date).format('DD/MM/YYYY HH:mm')}
            </span>
          ),
        },
        {
          title: 'Phân loại',
          dataIndex: 'paymentType',
          key: 'paymentType',
          width: 160,
          render: (type: string) => {
            switch (type) {
              case 'PAYMENT':
                return (
                  <Tag
                    color="success"
                    style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                  >
                    Thanh toán
                  </Tag>
                );
              case 'DEPOSIT':
                return (
                  <Tag
                    color="processing"
                    style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                  >
                    Đặt cọc
                  </Tag>
                );
              case 'REFUND':
                return (
                  <Tag
                    color="error"
                    style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                  >
                    Hoàn tiền
                  </Tag>
                );
              default:
                return <Tag style={{ whiteSpace: 'nowrap' }}>{type}</Tag>;
            }
          },
        },
        {
          title: 'Phương thức',
          dataIndex: 'paymentMethod',
          key: 'paymentMethod',
          width: 150,
          render: (method: string) => (
            <Tag
              color={method === 'CASH' ? 'green' : 'blue'}
              style={{ whiteSpace: 'nowrap' }}
            >
              {method === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}
            </Tag>
          ),
        },
        {
          title: 'Mã tham chiếu / Lý do',
          key: 'refOrReason',
          width: 220,
          render: (_, record) => (
            <div style={{ whiteSpace: 'nowrap' }}>
              {record.referenceNumber && (
                <div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    Mã GD ngân hàng:
                  </Text>{' '}
                  <Text code style={{ fontSize: 12 }}>
                    {record.referenceNumber}
                  </Text>
                </div>
              )}
              {record.reason && (
                <div style={{ fontSize: 12, color: '#595959' }}>
                  💬 {record.reason}
                </div>
              )}
            </div>
          ),
        },
        {
          title: 'Số tiền',
          dataIndex: 'amount',
          key: 'amount',
          width: 150,
          align: 'right',
          render: (amt: string, record) => (
            <Text
              strong
              style={{
                fontSize: 14,
                whiteSpace: 'nowrap',
                color: record.paymentType === 'REFUND' ? '#cf1322' : '#389e0d',
              }}
            >
              {record.paymentType === 'REFUND'
                ? `-${formatVND(amt)}`
                : `+${formatVND(amt)}`}
            </Text>
          ),
        },
        {
          title: 'Người thu',
          dataIndex: 'processedBy',
          key: 'processedBy',
          width: 180,
          render: (staffId: string) => {
            const staff = getStaff(staffId);
            return (
              <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                <Text strong>{staff.fullName}</Text>{' '}
                <Tag color={staff.color} style={{ fontSize: 10, margin: 0 }}>
                  {staff.roleTitle}
                </Tag>
              </span>
            );
          },
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 120,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => {
            const canRefundThis =
              canSettleOrAdjust &&
              record.status === 'CONFIRMED' &&
              ['PAYMENT', 'DEPOSIT'].includes(record.paymentType) &&
              folio.status === 'OPEN' &&
              getAvailableRefund(record) !== '0.00';

            return (
              <Space size={6} style={{ whiteSpace: 'nowrap' }}>
                <Tooltip title="Xem & In phiếu thu">
                  <Button
                    size="small"
                    icon={<PrinterOutlined />}
                    onClick={() => onPrintReceipt(record)}
                  />
                </Tooltip>
                {canRefundThis && (
                  <Tooltip title="Ghi nhận hoàn trả tiền">
                    <Button
                      size="small"
                      danger
                      icon={<RollbackOutlined />}
                      onClick={() => onOpenRefund(record)}
                    >
                      Hoàn tiền
                    </Button>
                  </Tooltip>
                )}
              </Space>
            );
          },
        },
      ],
      [
        canSettleOrAdjust,
        folio.status,
        getAvailableRefund,
        getStaff,
        onOpenRefund,
        onPrintReceipt,
        screens.xs,
      ],
    );

    return (
      <Card size="small" style={{ borderRadius: 8 }}>
        <Tabs
          activeKey={activeTab}
          onChange={onTabChange}
          items={[
            {
              key: 'items',
              label: (
                <Space>
                  <FileTextOutlined />
                  <span>Sổ cái chi phí & điều chỉnh ({itemsTotal})</span>
                </Space>
              ),
              children: (
                <Table
                  mobileLayout="table"
                  columns={itemColumns}
                  dataSource={folioItems}
                  rowKey="id"
                  loading={isItemsLoading}
                  scroll={{ x: 1100 }}
                  pagination={{
                    current: itemsPage,
                    pageSize: 20,
                    total: itemsTotal,
                    onChange: onItemsPageChange,
                    showTotal: (tot) => `Tổng cộng ${tot} mục ghi nợ/có`,
                  }}
                />
              ),
            },
            {
              key: 'payments',
              label: (
                <Space>
                  <DollarOutlined />
                  <span>Lịch sử Thanh toán & Hoàn tiền ({paymentsTotal})</span>
                </Space>
              ),
              children: (
                <Table
                  mobileLayout="table"
                  columns={paymentColumns}
                  dataSource={paymentList}
                  rowKey="id"
                  loading={isPaymentsLoading}
                  scroll={{ x: 1220 }}
                  pagination={{
                    current: paymentsPage,
                    pageSize: 20,
                    total: paymentsTotal,
                    onChange: onPaymentsPageChange,
                    showTotal: (tot) => `Tổng cộng ${tot} giao dịch thanh toán`,
                  }}
                />
              ),
            },
          ]}
        />
      </Card>
    );
  },
);
