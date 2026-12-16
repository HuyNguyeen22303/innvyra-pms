import React, { useCallback, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Col,
  Row,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckOutlined,
  CloseOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { useAuthStore } from '../../../store/authStore.ts';
import type {
  ServiceOrderItem,
  ServiceOrderStatus,
} from '../../../types/billing.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';
import { useStaffDirectory } from '../../../utils/staffDirectory.ts';
import { useServiceOrders } from '../hooks/useServiceOrders.ts';
import { CreateServiceOrderModal } from './CreateServiceOrderModal.tsx';

const { Text } = Typography;

const renderStatusTag = (status: ServiceOrderStatus) => {
  switch (status) {
    case 'REQUESTED':
      return (
        <Tooltip title="Yêu cầu đang chờ nhân viên cung cấp dịch vụ">
          <Tag color="warning">Chờ cung cấp</Tag>
        </Tooltip>
      );
    case 'COMPLETED':
      return (
        <Tooltip title="Dịch vụ đã hoàn thành">
          <Tag color="success">Đã hoàn thành</Tag>
        </Tooltip>
      );
    case 'CANCELLED':
      return (
        <Tooltip title="Yêu cầu dịch vụ đã bị hủy">
          <Tag color="default">Đã hủy</Tag>
        </Tooltip>
      );
    default:
      return <Tag>{status}</Tag>;
  }
};

export const ServiceOrdersTab: React.FC = () => {
  const { user } = useAuthStore();
  const canManageOrders = ['ADMIN', 'MANAGER', 'RECEPTIONIST'].includes(
    user?.role || '',
  );
  const { getStaff } = useStaffDirectory();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createSessionKey, setCreateSessionKey] = useState(0);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [selectedOrderForCancel, setSelectedOrderForCancel] =
    useState<ServiceOrderItem | null>(null);

  const handleCloseCreate = useCallback(() => {
    setIsCreateModalOpen(false);
  }, []);

  const handleCloseCancel = useCallback(() => {
    setIsCancelModalOpen(false);
    setSelectedOrderForCancel(null);
  }, []);

  const {
    tableOrderList,
    total,
    isLoading,
    refetch,
    statusFilter,
    setStatusFilter,
    searchKeyword,
    setSearchKeyword,
    page,
    setPage,
    pageSize,
    setPageSize,
    createOrder,
    isCreating,
    completeOrder,
    completeOrderPending,
    cancelOrder,
    isCancelling,
  } = useServiceOrders({
    onCreateSuccess: handleCloseCreate,
    onCancelSuccess: handleCloseCancel,
  });

  const columns = useMemo<ColumnsType<ServiceOrderItem>>(
    () => [
      {
        title: <span style={{ whiteSpace: 'nowrap' }}>Mã yêu cầu</span>,
        dataIndex: 'id',
        key: 'id',
        width: 100,
        render: (id: string) => (
          <span style={{ whiteSpace: 'nowrap' }}>
            <Text strong style={{ color: '#1b4d3e', fontFamily: 'monospace' }}>
              #{id}
            </Text>
          </span>
        ),
      },
      {
        title: 'Phòng & Khách hàng',
        key: 'resInfo',
        width: 200,
        render: (_, record) => {
          const { roomNumber, roomTypeName, guestName, confirmationCode } =
            record;

          return (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                minWidth: 0,
              }}
            >
              {roomNumber ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                    minWidth: 0,
                  }}
                >
                  <Tag
                    color="geekblue"
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      padding: '1px 8px',
                      margin: 0,
                    }}
                  >
                    Phòng #{roomNumber}
                  </Tag>
                  {roomTypeName && (
                    <Text
                      type="secondary"
                      style={{ fontSize: 11, overflowWrap: 'anywhere' }}
                    >
                      ({roomTypeName})
                    </Text>
                  )}
                </div>
              ) : (
                <Tag
                  color="orange"
                  style={{ width: 'fit-content', margin: 0, fontSize: 11 }}
                >
                  Đơn #{record.reservationId}
                </Tag>
              )}

              {guestName && (
                <div style={{ fontSize: 12 }}>
                  <Text
                    strong
                    style={{ color: '#0f172a', overflowWrap: 'anywhere' }}
                  >
                    {guestName}
                  </Text>
                </div>
              )}

              <div style={{ fontSize: 11, color: '#64748b' }}>
                Mã đặt:{' '}
                <Text
                  code
                  style={{
                    fontSize: 10,
                    whiteSpace: 'normal',
                    overflowWrap: 'anywhere',
                  }}
                >
                  #{confirmationCode || record.reservationId}
                </Text>
              </div>
            </div>
          );
        },
      },
      {
        title: 'Chi tiết dịch vụ',
        key: 'items',
        width: 320,
        render: (_, record) => (
          <Space
            orientation="vertical"
            size={6}
            style={{ width: '100%', minWidth: 0 }}
          >
            {record.items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: '6px 8px',
                  background: '#fafafa',
                  borderRadius: 4,
                  border: '1px solid #f0f0f0',
                  gap: 2,
                  width: '100%',
                  minWidth: 0,
                }}
              >
                <Text
                  strong
                  style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                >
                  {item.nameSnapshot}
                </Text>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '2px 10px',
                    fontSize: 11,
                  }}
                >
                  <span style={{ color: '#64748b' }}>
                    x{item.quantity} {item.unitSnapshot}
                  </span>
                  <span style={{ color: '#595959' }}>
                    Đơn giá: {formatVND(item.unitPriceSnapshot)}
                  </span>
                </div>
              </div>
            ))}
            {record.notes && (
              <div
                style={{
                  fontSize: 11,
                  color: '#8c8c8c',
                  fontStyle: 'italic',
                  marginTop: 2,
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                }}
              >
                💬 Ghi chú: {record.notes}
              </div>
            )}
          </Space>
        ),
      },
      {
        title: 'Tổng tiền',
        key: 'totalOrder',
        width: 120,
        render: (_, record) => {
          const orderTotal = record.items.reduce(
            (sum, item) => sum + parseFloat(item.lineTotal || '0'),
            0,
          );
          return (
            <Text
              strong
              style={{ fontSize: 14, color: '#1b4d3e', whiteSpace: 'nowrap' }}
            >
              {formatVND(orderTotal)}
            </Text>
          );
        },
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        key: 'status',
        width: 155,
        render: (status: ServiceOrderStatus, record) => (
          <div style={{ minWidth: 0 }}>
            {renderStatusTag(status)}
            {record.cancellationReason && (
              <div
                style={{
                  fontSize: 11,
                  color: '#ff4d4f',
                  marginTop: 4,
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                }}
              >
                Lý do: {record.cancellationReason}
              </div>
            )}
          </div>
        ),
      },
      {
        title: 'Nhân viên & Thời gian',
        key: 'meta',
        width: 185,
        render: (_, record) => {
          const creator = getStaff(record.createdBy);
          const completer = record.completedBy
            ? getStaff(record.completedBy)
            : null;
          const canceller = record.cancelledBy
            ? getStaff(record.cancelledBy)
            : null;

          return (
            <div style={{ fontSize: 12, minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Text
                  strong
                  style={{ color: '#0f172a', overflowWrap: 'anywhere' }}
                >
                  {creator.fullName}
                </Text>
                <Tag
                  color={creator.color}
                  style={{ fontSize: 10, margin: 0, padding: '0 4px' }}
                >
                  {creator.roleTitle}
                </Tag>
              </div>
              <div
                style={{
                  color: '#8c8c8c',
                  fontSize: 11,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                }}
              >
                {dayjs(record.createdAt).format('DD/MM/YYYY HH:mm')}
              </div>

              {record.status === 'COMPLETED' && completer && (
                <div
                  style={{
                    fontSize: 11,
                    color: '#389e0d',
                    marginTop: 4,
                    whiteSpace: 'normal',
                    overflowWrap: 'anywhere',
                  }}
                >
                  ✓ Đã giao: {completer.fullName} ({completer.roleTitle})
                </div>
              )}

              {record.status === 'CANCELLED' && canceller && (
                <div
                  style={{
                    fontSize: 11,
                    color: '#cf1322',
                    marginTop: 4,
                    whiteSpace: 'normal',
                    overflowWrap: 'anywhere',
                  }}
                >
                  ✕ Hủy bởi: {canceller.fullName}
                </div>
              )}
            </div>
          );
        },
      },
      ...(canManageOrders
        ? [
            {
              title: 'Thao tác',
              key: 'actions',
              width: 165,
              render: (_: unknown, record: ServiceOrderItem) => {
                if (record.status !== 'REQUESTED') return null;
                return (
                  <Space size={4} style={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Hoàn thành order (tự động ghi nợ vào Folio)">
                      <Button
                        size="small"
                        type="primary"
                        icon={<CheckOutlined />}
                        style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
                        loading={completeOrderPending}
                        onClick={() => completeOrder(record.id)}
                      >
                        Xong
                      </Button>
                    </Tooltip>
                    <Tooltip title="Hủy yêu cầu">
                      <Button
                        size="small"
                        danger
                        icon={<CloseOutlined />}
                        onClick={() => {
                          setSelectedOrderForCancel(record);
                          setIsCancelModalOpen(true);
                        }}
                      >
                        Hủy
                      </Button>
                    </Tooltip>
                  </Space>
                );
              },
            },
          ]
        : []),
    ],
    [canManageOrders, completeOrder, completeOrderPending, getStaff],
  );

  return (
    <div>
      <Card size="small" style={{ marginBottom: 16, borderRadius: 8 }}>
        <Row gutter={[16, 16]} justify="space-between" align="middle">
          <Col xs={24} sm={16} md={12}>
            <Space wrap size={10} style={{ width: '100%' }}>
              <DebouncedSearchInput
                placeholder="Tìm tên khách, số phòng, mã đặt..."
                prefix={<SearchOutlined style={{ color: '#8c8c8c' }} />}
                value={searchKeyword}
                onChange={(val) => {
                  setSearchKeyword(val);
                  setPage(1);
                }}
                style={{ width: 300 }}
                allowClear
              />
              <ResponsiveFilters
                activeCount={Number(Boolean(statusFilter))}
                onReset={() => {
                  setStatusFilter(undefined);
                  setPage(1);
                }}
              >
                <Select<ServiceOrderStatus | 'ALL' | undefined>
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(!val || val === 'ALL' ? undefined : val);
                    setPage(1);
                  }}
                  placeholder="Lọc trạng thái..."
                  style={{ width: 170 }}
                  allowClear
                  options={[
                    { value: 'ALL', label: 'Tất cả trạng thái' },
                    { value: 'REQUESTED', label: 'Chờ cung cấp' },
                    { value: 'COMPLETED', label: 'Đã hoàn thành' },
                    { value: 'CANCELLED', label: 'Đã hủy' },
                  ]}
                />
                <Button icon={<ReloadOutlined />} onClick={() => refetch()}>
                  Làm mới
                </Button>
              </ResponsiveFilters>
            </Space>
          </Col>
          <Col xs={24} sm={8} md={12} style={{ textAlign: 'right' }}>
            {canManageOrders && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                style={{ background: '#1b4d3e', borderColor: '#1b4d3e' }}
                onClick={() => {
                  setCreateSessionKey((k) => k + 1);
                  setIsCreateModalOpen(true);
                }}
              >
                Tạo yêu cầu dịch vụ
              </Button>
            )}
          </Col>
        </Row>
      </Card>

      <Table
        columns={columns}
        dataSource={tableOrderList}
        rowKey="id"
        loading={isLoading}
        scroll={{ x: canManageOrders ? 1250 : 1080 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50'],
          onChange: (p, ps) => {
            setPage(p);
            setPageSize(ps);
          },
          showTotal: (tot) => `Tổng cộng ${tot} đơn dịch vụ`,
        }}
      />

      <CreateServiceOrderModal
        key={createSessionKey}
        open={isCreateModalOpen}
        confirmLoading={isCreating}
        onCancel={handleCloseCreate}
        onSubmit={createOrder}
      />

      <ReasonConfirmModal
        open={isCancelModalOpen}
        title={
          <Space>
            <CloseOutlined style={{ color: '#ff4d4f' }} />
            <span>Hủy Yêu cầu Dịch vụ #{selectedOrderForCancel?.id}</span>
          </Space>
        }
        okText="Xác nhận Hủy"
        cancelText="Quay lại"
        okButtonProps={{ danger: true }}
        confirmLoading={isCancelling}
        extraContent={
          <Text>
            Bạn có chắc chắn muốn hủy yêu cầu dịch vụ này? Hành động này không
            thể hoàn tác.
          </Text>
        }
        fieldLabel="Lý do hủy yêu cầu:"
        placeholder="VD: Khách báo hủy order, hết nguyên liệu pha chế, đổi món khác..."
        requiredMessage="Vui lòng nhập lý do hủy yêu cầu dịch vụ!"
        onCancel={handleCloseCancel}
        onConfirm={(reason) => {
          if (selectedOrderForCancel) {
            cancelOrder({
              id: selectedOrderForCancel.id,
              reason,
            });
          }
        }}
      />
    </div>
  );
};
