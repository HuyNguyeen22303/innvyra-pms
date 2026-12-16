import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Grid,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CalendarOutlined,
  EditOutlined,
  EyeOutlined,
  LoginOutlined,
  RightOutlined,
  StopOutlined,
  UserDeleteOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import type {
  BookingSource,
  ReservationStatus,
  ReservationSummaryItem,
} from '../../../types/reservations.types.ts';
import { formatVndCurrency as formatCurrency } from '../../../utils/currency.ts';
import { canMarkNoShow } from '../../../utils/reservationAmendments.ts';
import { ExtendStayModal } from '../../stays/ExtendStayModal.tsx';
import { AmendReservationModal } from '../AmendReservationModal.tsx';
import { useRoomTypesLookup } from '../hooks/useReservationLookups.ts';
import {
  useReservationLifecycleMutations,
  useReservationsList,
} from '../hooks/useReservationsList.ts';
import {
  BOOKING_SOURCE_LABELS,
  STATUS_CONFIG,
  type QrBookingRequest,
} from '../reservations.constants.ts';
import { ReservationDetailDrawer } from './ReservationDetailDrawer.tsx';
import { ReservationFilterBar } from './ReservationFilterBar.tsx';
import { ReservationKpiCards } from './ReservationKpiCards.tsx';
import { ReservationsTable } from './ReservationsTable.tsx';

const { Text } = Typography;

type LifecycleModal = 'cancel' | 'noShow' | null;

export interface ReservationListTabProps {
  hotelDate: string;
  canWrite: boolean;
  isAccountant: boolean;
  onTotalChange: (total: number) => void;
  onUpdatingChange: (updating: boolean) => void;
  onOpenQr: (request: QrBookingRequest) => void;
}

export const ReservationListTab: React.FC<ReservationListTabProps> = React.memo(
  ({
    hotelDate,
    canWrite,
    isAccountant,
    onTotalChange,
    onUpdatingChange,
    onOpenQr,
  }) => {
    const screens = Grid.useBreakpoint();
    const navigate = useNavigate();

    const [searchCode, setSearchCode] = useState<string>('');
    const [guestSearch, setGuestSearch] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<
      ReservationStatus | undefined
    >(undefined);
    const [sourceFilter, setSourceFilter] = useState<BookingSource | undefined>(
      undefined,
    );
    const [dateRangeFilter, setDateRangeFilter] = useState<
      [Dayjs | null, Dayjs | null] | null
    >(null);
    const [pendingSearches, setPendingSearches] = useState<{
      code: boolean;
      guest: boolean;
    }>({
      code: false,
      guest: false,
    });

    const handleCodePendingChange = useCallback((pending: boolean) => {
      setPendingSearches((prev) =>
        prev.code === pending ? prev : { ...prev, code: pending },
      );
    }, []);

    const handleGuestPendingChange = useCallback((pending: boolean) => {
      setPendingSearches((prev) =>
        prev.guest === pending ? prev : { ...prev, guest: pending },
      );
    }, []);

    const [selectedReservationId, setSelectedReservationId] = useState<
      string | null
    >(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);

    const [activeModal, setActiveModal] = useState<LifecycleModal>(null);
    const [actionReservation, setActionReservation] =
      useState<ReservationSummaryItem | null>(null);

    const [amendReservationId, setAmendReservationId] = useState<string | null>(
      null,
    );
    const [extendReservationId, setExtendReservationId] = useState<
      string | null
    >(null);

    const roomTypesList = useRoomTypesLookup(canWrite);

    const { reservations, stats, isLoading, isFetching } = useReservationsList({
      searchCode,
      guestSearch,
      isAccountant,
      statusFilter,
      sourceFilter,
      dateRangeFilter,
    });

    const deferredReservations = useDeferredValue(reservations);
    const tableReservations =
      deferredReservations.length > 0 ? deferredReservations : reservations;

    const isUpdating =
      pendingSearches.code || pendingSearches.guest || isFetching;

    useEffect(() => {
      onTotalChange(stats.total);
    }, [stats.total, onTotalChange]);

    useEffect(() => {
      onUpdatingChange(isUpdating);
    }, [isUpdating, onUpdatingChange]);

    const closeLifecycleModal = useCallback(() => {
      setActiveModal(null);
      setActionReservation(null);
    }, []);

    const { cancelMutation, noShowMutation } = useReservationLifecycleMutations(
      {
        onCancelSuccess: closeLifecycleModal,
        onNoShowSuccess: closeLifecycleModal,
      },
    );

    const handleOpenCancelModal = useCallback(
      (record: ReservationSummaryItem) => {
        setActionReservation(record);
        setActiveModal('cancel');
      },
      [],
    );

    const handleOpenNoShowModal = useCallback(
      (record: ReservationSummaryItem) => {
        setActionReservation(record);
        setActiveModal('noShow');
      },
      [],
    );

    const columns = useMemo<ColumnsType<ReservationSummaryItem>>(
      () => [
        {
          title: 'Mã đặt phòng',
          dataIndex: 'confirmationCode',
          key: 'confirmationCode',
          width: 170,
          render: (code: string) => (
            <Space orientation="vertical" size={2}>
              <Text strong style={{ color: '#1677ff', letterSpacing: 0.5 }}>
                {code}
              </Text>
            </Space>
          ),
        },
        {
          title: 'Khách hàng',
          key: 'guest',
          width: 220,
          render: (_, record) => (
            <Space style={{ whiteSpace: 'nowrap' }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  backgroundColor: '#e6f4ff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#1677ff',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                <UserOutlined />
              </div>
              <div>
                <Text strong style={{ whiteSpace: 'nowrap' }}>
                  {record.bookerGuest?.fullName || 'Chưa cập nhật'}
                </Text>
              </div>
            </Space>
          ),
        },
        {
          title: 'Khoảng thời gian lưu trú',
          key: 'stayDates',
          width: 220,
          render: (_, record) => {
            const checkIn = dayjs(record.checkInDate).format('DD/MM/YYYY');
            const checkOut = dayjs(record.checkOutDate).format('DD/MM/YYYY');
            return (
              <div style={{ whiteSpace: 'nowrap' }}>
                <Space size={4}>
                  <CalendarOutlined style={{ color: '#8c8c8c' }} />
                  <Text>{checkIn}</Text>
                  <RightOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />
                  <Text>{checkOut}</Text>
                </Space>
                <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>
                  {record.totalNights} đêm • {record.totalRooms} phòng
                </div>
              </div>
            );
          },
        },
        {
          title: 'Kênh đặt',
          dataIndex: 'bookingSource',
          key: 'bookingSource',
          width: 140,
          render: (source: BookingSource) => {
            const item = BOOKING_SOURCE_LABELS[source] || {
              text: source,
              color: 'default',
            };
            return <Tag color={item.color}>{item.text}</Tag>;
          },
        },
        {
          title: 'Tổng tiền',
          dataIndex: 'totalAmount',
          key: 'totalAmount',
          width: 150,
          align: 'right',
          render: (amount: string) => (
            <Text
              strong
              style={{ color: '#389e0d', fontSize: 14, whiteSpace: 'nowrap' }}
            >
              {formatCurrency(amount)}
            </Text>
          ),
        },
        {
          title: 'Trạng thái',
          dataIndex: 'status',
          key: 'status',
          width: 160,
          render: (status: ReservationStatus) => {
            const conf = STATUS_CONFIG[status] || {
              text: status,
              color: 'default',
              badgeStatus: 'default' as const,
            };
            return (
              <Badge
                status={conf.badgeStatus}
                text={
                  <Text strong style={{ whiteSpace: 'nowrap' }}>
                    {conf.text}
                  </Text>
                }
              />
            );
          },
        },
        {
          title: 'Ngày tạo',
          dataIndex: 'createdAt',
          key: 'createdAt',
          width: 150,
          render: (createdAt: string) => (
            <Text
              type="secondary"
              style={{ fontSize: 12, whiteSpace: 'nowrap' }}
            >
              {dayjs(createdAt).format('DD/MM/YYYY HH:mm')}
            </Text>
          ),
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 210,
          fixed: screens.xs ? false : 'right',
          render: (_, record) => {
            const isConfirmed = record.status === 'CONFIRMED';
            const allowNoShow = canMarkNoShow(record.checkInDate, hotelDate);
            return (
              <Space size="small">
                <Tooltip title="Xem chi tiết đơn đặt phòng">
                  <Button
                    type="text"
                    icon={<EyeOutlined />}
                    onClick={() => {
                      setSelectedReservationId(record.id);
                      setIsDrawerOpen(true);
                    }}
                  />
                </Tooltip>
                {canWrite &&
                  (record.status === 'CONFIRMED' ||
                    record.status === 'PARTIALLY_CHECKED_IN') && (
                    <Tooltip title="Làm thủ tục nhận phòng (Check-in)">
                      <Button
                        type="text"
                        icon={<LoginOutlined style={{ color: '#52c41a' }} />}
                        onClick={() =>
                          navigate(
                            `/stays?tab=arrivals&reservationId=${record.id}`,
                          )
                        }
                      />
                    </Tooltip>
                  )}
                {canWrite && isConfirmed && (
                  <Tooltip title="Chỉnh sửa đơn đặt phòng">
                    <Button
                      type="text"
                      icon={<EditOutlined style={{ color: '#1677ff' }} />}
                      onClick={() => setAmendReservationId(record.id)}
                    />
                  </Tooltip>
                )}
                {canWrite && record.status === 'CHECKED_IN' && (
                  <Tooltip title="Gia hạn lưu trú">
                    <Button
                      type="text"
                      icon={<CalendarOutlined style={{ color: '#1677ff' }} />}
                      onClick={() => setExtendReservationId(record.id)}
                    />
                  </Tooltip>
                )}
                {canWrite && isConfirmed && (
                  <Tooltip
                    title={
                      allowNoShow
                        ? 'Đánh dấu khách không đến (No-show)'
                        : 'Chỉ đánh dấu No-show từ ngày nhận phòng trở đi'
                    }
                  >
                    <Button
                      type="text"
                      disabled={!allowNoShow}
                      icon={
                        <UserDeleteOutlined
                          style={{ color: allowNoShow ? '#fa8c16' : undefined }}
                        />
                      }
                      onClick={() => handleOpenNoShowModal(record)}
                    />
                  </Tooltip>
                )}
                {canWrite && isConfirmed && (
                  <Tooltip title="Hủy đơn đặt phòng này">
                    <Button
                      type="text"
                      danger
                      icon={<StopOutlined />}
                      onClick={() => handleOpenCancelModal(record)}
                    />
                  </Tooltip>
                )}
              </Space>
            );
          },
        },
      ],
      [
        canWrite,
        hotelDate,
        screens.xs,
        navigate,
        handleOpenCancelModal,
        handleOpenNoShowModal,
      ],
    );

    const isFutureNoShowCheckIn =
      Boolean(actionReservation?.checkInDate) &&
      actionReservation!.checkInDate.slice(0, 10) > hotelDate;

    return (
      <>
        <ReservationKpiCards stats={stats} />

        <ReservationFilterBar
          isAccountant={isAccountant}
          onCodePendingChange={handleCodePendingChange}
          onGuestPendingChange={handleGuestPendingChange}
          searchCode={searchCode}
          setSearchCode={setSearchCode}
          guestSearch={guestSearch}
          setGuestSearch={setGuestSearch}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          sourceFilter={sourceFilter}
          setSourceFilter={setSourceFilter}
          dateRangeFilter={dateRangeFilter}
          setDateRangeFilter={setDateRangeFilter}
        />

        {isAccountant && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            title="Quyền Kế toán"
            description="Bạn đang xem danh sách đơn đặt phòng phục vụ đối soát tài chính. Tính năng tạo mới, hủy đơn và tra cứu định danh khách lưu trú được giới hạn cho bộ phận Lễ tân."
          />
        )}

        <ReservationsTable
          columns={columns}
          data={tableReservations}
          loading={isLoading}
          canWrite={canWrite}
        />

        <ReservationDetailDrawer
          open={isDrawerOpen}
          reservationId={selectedReservationId}
          hotelDate={hotelDate}
          canWrite={canWrite}
          isAccountant={isAccountant}
          onClose={() => {
            setIsDrawerOpen(false);
            setSelectedReservationId(null);
          }}
          onAmend={setAmendReservationId}
          onExtend={setExtendReservationId}
          onMarkNoShow={handleOpenNoShowModal}
          onOpenQr={onOpenQr}
        />

        <AmendReservationModal
          open={Boolean(amendReservationId)}
          reservationId={amendReservationId}
          hotelDate={hotelDate}
          roomTypes={roomTypesList}
          onCancel={() => setAmendReservationId(null)}
        />

        <ExtendStayModal
          open={Boolean(extendReservationId)}
          reservationId={extendReservationId}
          hotelDate={hotelDate}
          onCancel={() => setExtendReservationId(null)}
        />

        <ReasonConfirmModal
          open={activeModal === 'cancel'}
          title={
            <Space>
              <StopOutlined style={{ color: '#ff4d4f' }} />
              <span>
                Hủy Đơn Đặt Phòng: {actionReservation?.confirmationCode}
              </span>
            </Space>
          }
          okText="Xác nhận Hủy Đơn"
          okButtonProps={{ danger: true }}
          confirmLoading={cancelMutation.isPending}
          alert={{
            type: 'warning',
            title: 'Cảnh báo quy trình khách sạn',
            description:
              'Khi xác nhận hủy đơn, toàn bộ các đêm phòng đã giữ chỗ cho khách hàng sẽ được giải phóng ngay lập tức trên hệ thống và quay lại trạng thái phòng trống cho khách khác đặt. Thao tác này KHÔNG thể hoàn tác.',
          }}
          fieldLabel="Lý do hủy đặt phòng:"
          placeholder="Vui lòng nêu rõ lý do hủy (VD: Khách báo hủy chuyến bay, thay đổi lịch công tác, khách đổi ngày sang tháng sau...)"
          rows={3}
          requiredMessage="Vui lòng nhập lý do hủy đặt phòng!"
          requiredMessageType="warning"
          onCancel={closeLifecycleModal}
          onConfirm={(reason) => {
            if (actionReservation) {
              cancelMutation.mutate({ id: actionReservation.id, reason });
            }
          }}
        />

        <ReasonConfirmModal
          open={activeModal === 'noShow'}
          title={
            <Space>
              <UserDeleteOutlined style={{ color: '#fa8c16' }} />
              <span>
                Khách không đến (No-show): {actionReservation?.confirmationCode}
              </span>
            </Space>
          }
          okText="Xác nhận Khách Không Đến"
          okButtonProps={{ danger: true, disabled: isFutureNoShowCheckIn }}
          confirmLoading={noShowMutation.isPending}
          alert={{
            type: 'warning',
            title: 'Đơn sẽ được chuyển sang trạng thái Không đến (No-show)',
            description:
              'Đơn đặt phòng sẽ không bị hủy mà được ghi nhận là khách không đến. Toàn bộ đêm phòng đã giữ chỗ sẽ được giải phóng ngay lập tức để phục vụ khách khác. Thao tác này KHÔNG thể hoàn tác.',
          }}
          extraContent={
            isFutureNoShowCheckIn ? (
              <Alert
                type="error"
                showIcon
                title={`Ngày nhận phòng là ${dayjs(actionReservation?.checkInDate).format('DD/MM/YYYY')} (chưa tới)`}
                description="Chỉ được đánh dấu No-show kể từ ngày nhận phòng trở đi theo múi giờ khách sạn."
              />
            ) : null
          }
          fieldLabel="Lý do khách không đến:"
          placeholder="VD: Khách không đến nhận phòng, không liên hệ được sau nhiều lần gọi, khách báo hủy chuyến..."
          rows={3}
          requiredMessage="Vui lòng nhập lý do khách không đến!"
          requiredMessageType="warning"
          onCancel={closeLifecycleModal}
          onConfirm={(reason) => {
            if (isFutureNoShowCheckIn || !actionReservation) return;
            noShowMutation.mutate({ id: actionReservation.id, reason });
          }}
        />
      </>
    );
  },
);
