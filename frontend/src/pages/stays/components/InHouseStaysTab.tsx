import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Select,
  Typography,
} from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import type { StayStatus, StaySummaryItem } from '../../../types/stays.types.ts';
import { ExtendStayModal } from '../ExtendStayModal.tsx';
import { useStayActionMutations } from '../hooks/useStaysMutations.tsx';
import {
  useRoomsLookupForStays,
  useStaysList,
} from '../hooks/useStaysQueries.ts';
import { STAY_STATUS_FILTER_OPTIONS } from '../stays.constants.ts';
import { CheckoutStayModal } from './CheckoutStayModal.tsx';
import { InHouseStaysTable } from './InHouseStaysTable.tsx';
import { StayDetailDrawer } from './StayDetailDrawer.tsx';
import { TransferRoomModal } from './TransferRoomModal.tsx';

const { Text } = Typography;

const KPI_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

type StayActionModal = 'checkout' | 'transfer' | null;

export interface InHouseStaysTabProps {
  hotelDate?: string;
  canWrite: boolean;
  isAccountant: boolean;
  isActiveTab: boolean;
  stayIdParam: string | null;
  scheduledCheckOutDate?: string;
  onClearScheduledDate: () => void;
  onClearStayIdParam: () => void;
  onInHouseCountChange: (count: number) => void;
}

export const InHouseStaysTab: React.FC<InHouseStaysTabProps> = React.memo(
  ({
    hotelDate,
    canWrite,
    isAccountant,
    isActiveTab,
    stayIdParam,
    scheduledCheckOutDate,
    onClearScheduledDate,
    onClearStayIdParam,
    onInHouseCountChange,
  }) => {
    const [searchKeyword, setSearchKeyword] = useState<string>('');
    const searchTerm = searchKeyword.trim();
    const [selectedStatus, setSelectedStatus] = useState<
      StayStatus | undefined
    >(undefined);
    const statusFilter = scheduledCheckOutDate ? 'CHECKED_IN' : selectedStatus;
    const [staysPage, setStaysPage] = useState(1);
    const [staysPageSize, setStaysPageSize] = useState<number>(15);

    const [localStayId, setLocalStayId] = useState<string | null>(null);
    const selectedStayId = isActiveTab ? stayIdParam || localStayId : null;

    const [activeModal, setActiveModal] = useState<StayActionModal>(null);
    const [actionStay, setActionStay] = useState<StaySummaryItem | null>(null);
    const [extendReservationId, setExtendReservationId] = useState<
      string | null
    >(null);

    const {
      stayRows,
      stats,
      lastPage,
      hasData,
      isLoading,
      isError,
      isPlaceholderData,
      refetch,
    } = useStaysList({
      scheduledCheckOutDate,
      page: staysPage,
      pageSize: staysPageSize,
      statusFilter,
      searchTerm,
    });

    if (hasData && !isPlaceholderData && staysPage > lastPage) {
      setStaysPage(lastPage);
    }

    useEffect(() => {
      onInHouseCountChange(stats.inHouse);
    }, [stats.inHouse, onInHouseCountChange]);

    const allRoomsList = useRoomsLookupForStays(
      canWrite && activeModal === 'transfer',
    );

    const eligibleRoomsForTransfer = useMemo(() => {
      if (activeModal !== 'transfer' || !actionStay) return [];
      return allRoomsList.filter(
        (r) =>
          r.roomType.id === actionStay.roomType.id &&
          r.id !== actionStay.room.id &&
          r.housekeepingStatus === 'READY' &&
          r.physicalStatus === 'ACTIVE' &&
          r.occupancyStatus === 'VACANT' &&
          r.isActive !== false,
      );
    }, [actionStay, activeModal, allRoomsList]);

    const closeActionModal = useCallback(() => {
      setActiveModal(null);
      setActionStay(null);
    }, []);

    const { checkoutMutation, transferMutation } = useStayActionMutations({
      onCheckoutSuccess: closeActionModal,
      onTransferSuccess: closeActionModal,
    });

    const handleOpenCheckout = useCallback((record: StaySummaryItem) => {
      setActionStay(record);
      setActiveModal('checkout');
    }, []);

    const handleOpenTransfer = useCallback((record: StaySummaryItem) => {
      setActionStay(record);
      setActiveModal('transfer');
    }, []);

    const closeStayDetail = useCallback(() => {
      setLocalStayId(null);
      if (stayIdParam) {
        onClearStayIdParam();
      }
    }, [onClearStayIdParam, stayIdParam]);

    const handleClearScheduledDate = useCallback(() => {
      onClearScheduledDate();
      setSelectedStatus(undefined);
      setStaysPage(1);
    }, [onClearScheduledDate]);

    const handlePageChange = useCallback(
      (page: number, size: number) => {
        setStaysPage(size === staysPageSize ? page : 1);
        setStaysPageSize(size);
      },
      [staysPageSize],
    );

    return (
      <>
        <Row
          gutter={[16, 16]}
          className="pms-kpi-row pms-kpi-row--counts"
          style={{ marginBottom: 16 }}
        >
          <Col xs={12} sm={8} md={8}>
            <Card
              size="small"
              variant="outlined"
              className="pms-kpi-card"
              style={{
                height: '100%',
                borderRadius: 8,
                borderColor: '#b7eb8f',
                background: '#f6ffed',
              }}
              styles={{ body: KPI_BODY_STYLE }}
            >
              <Text style={{ fontSize: 12, color: '#389e0d' }}>
                Khách đang lưu trú
              </Text>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: '#389e0d',
                  marginTop: 4,
                }}
              >
                {stats.inHouse}
              </div>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={8}>
            <Card
              size="small"
              variant="outlined"
              className="pms-kpi-card"
              style={{
                height: '100%',
                borderRadius: 8,
                borderColor: '#d3adf7',
                background: '#f9f0ff',
              }}
              styles={{ body: KPI_BODY_STYLE }}
            >
              <Text style={{ fontSize: 12, color: '#531dab' }}>
                Đã trả phòng
              </Text>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: '#531dab',
                  marginTop: 4,
                }}
              >
                {stats.checkedOut}
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8} md={8}>
            <Card
              size="small"
              variant="outlined"
              className="pms-kpi-card"
              style={{ height: '100%', borderRadius: 8, background: '#fafafa' }}
              styles={{ body: KPI_BODY_STYLE }}
            >
              <Text type="secondary" style={{ fontSize: 12 }}>
                Tổng lượt lưu trú ghi nhận
              </Text>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: '#1f1f1f',
                  marginTop: 4,
                }}
              >
                {stats.total}
              </div>
            </Card>
          </Col>
        </Row>

        {scheduledCheckOutDate && (
          <Alert
            type="info"
            showIcon
            title={`Đang lưu trú · Trả dự kiến ngày ${dayjs(scheduledCheckOutDate).format('DD/MM/YYYY')}`}
            style={{ marginBottom: 12 }}
            action={
              <Button size="small" onClick={handleClearScheduledDate}>
                Bỏ lọc ngày trả
              </Button>
            }
          />
        )}

        <Card size="small" style={{ marginBottom: 16, borderRadius: 8 }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={14} md={10}>
              <DebouncedSearchInput
                placeholder={
                  isAccountant
                    ? 'Tìm theo số phòng hoặc mã đơn đặt phòng...'
                    : 'Tìm theo tên khách, số phòng hoặc mã đơn đặt phòng...'
                }
                prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                value={searchKeyword}
                onChange={(val) => {
                  setSearchKeyword(val);
                  setStaysPage(1);
                }}
                allowClear
                maxLength={100}
                debounceMs={180}
              />
            </Col>
            {!scheduledCheckOutDate && (
              <ResponsiveFilters
                activeCount={Number(Boolean(statusFilter))}
                onReset={() => {
                  setSelectedStatus(undefined);
                  setStaysPage(1);
                }}
              >
                <Col xs={24} sm={10} md={6}>
                  <Select<StayStatus | 'ALL' | undefined>
                    placeholder="Trạng thái lưu trú"
                    style={{ width: '100%' }}
                    value={statusFilter}
                    onChange={(val) => {
                      setSelectedStatus(!val || val === 'ALL' ? undefined : val);
                      setStaysPage(1);
                    }}
                    allowClear
                    options={STAY_STATUS_FILTER_OPTIONS}
                  />
                </Col>
              </ResponsiveFilters>
            )}
          </Row>
        </Card>

        {isAccountant && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            title="Quyền Kế toán"
            description="Bạn đang xem danh sách lượt lưu trú phục vụ đối soát công nợ & tài chính. Quyền check-in nhận phòng, đổi phòng và trả phòng được giới hạn cho bộ phận Lễ tân và Quản lý."
          />
        )}

        {isError && (
          <Alert
            title="Chưa tải được danh sách lưu trú"
            showIcon
            type="error"
            action={<Button onClick={() => void refetch()}>Thử lại</Button>}
          />
        )}

        <InHouseStaysTable
          stayRows={stayRows}
          isLoading={isLoading}
          page={staysPage}
          pageSize={staysPageSize}
          total={stats.total}
          canWrite={canWrite}
          onPageChange={handlePageChange}
          onViewDetail={setLocalStayId}
          onTransfer={handleOpenTransfer}
          onExtend={setExtendReservationId}
          onCheckout={handleOpenCheckout}
        />

        <CheckoutStayModal
          open={activeModal === 'checkout'}
          stay={actionStay}
          confirmLoading={checkoutMutation.isPending}
          onCancel={closeActionModal}
          onConfirm={(stayId, notes) =>
            checkoutMutation.mutate({ id: stayId, data: { notes: notes || null } })
          }
        />

        <TransferRoomModal
          open={activeModal === 'transfer'}
          stay={actionStay}
          eligibleRooms={eligibleRoomsForTransfer}
          confirmLoading={transferMutation.isPending}
          onCancel={closeActionModal}
          onConfirm={(stayId, toRoomId, reason) =>
            transferMutation.mutate({ id: stayId, data: { toRoomId, reason } })
          }
        />

        <StayDetailDrawer
          stayId={selectedStayId}
          canWrite={canWrite}
          onClose={closeStayDetail}
          onExtend={setExtendReservationId}
          onCheckout={handleOpenCheckout}
        />

        <ExtendStayModal
          open={Boolean(extendReservationId)}
          reservationId={extendReservationId}
          hotelDate={hotelDate}
          onCancel={() => setExtendReservationId(null)}
        />
      </>
    );
  },
);
