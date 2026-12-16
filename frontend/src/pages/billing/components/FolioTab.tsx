import React, { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Spin, Typography } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../../store/authStore.ts';
import type { ReservationStatus } from '../../../types/reservations.types.ts';
import {
  useBillingReservationList,
  useFolioByIdResolver,
} from '../hooks/useFolioQueries.ts';
import { FolioDetailView } from './FolioDetailView.tsx';
import { FolioReservationList } from './FolioReservationList.tsx';

const { Text } = Typography;

export const FolioTab: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const userRole = user?.role || '';
  const isAccountant = userRole === 'ACCOUNTANT';
  const canOpenOrPay = [
    'ADMIN',
    'MANAGER',
    'RECEPTIONIST',
    'ACCOUNTANT',
  ].includes(userRole);
  const canSettleOrAdjust = ['ADMIN', 'MANAGER', 'ACCOUNTANT'].includes(
    userRole,
  );

  const folioIdParam = searchParams.get('folioId');
  const reservationIdParam = searchParams.get('reservationId');
  const selectedReservationId = reservationIdParam || '';

  const [resTableSearch, setResTableSearch] = useState<string>('');
  const [resTableStatus, setResTableStatus] = useState<
    ReservationStatus | undefined
  >(undefined);
  const [resTablePage, setResTablePage] = useState<number>(1);
  const [resTablePageSize, setResTablePageSize] = useState<number>(10);

  const {
    data: folioByIdRes,
    isLoading: isFolioByIdLoading,
    error: folioByIdError,
  } = useFolioByIdResolver(folioIdParam, reservationIdParam);

  useEffect(() => {
    if (folioIdParam && !reservationIdParam && folioByIdRes?.data?.reservationId) {
      const resId = String(folioByIdRes.data.reservationId);
      queryClient.setQueryData(['billing-folio', resId], folioByIdRes);
      setSearchParams({ reservationId: resId }, { replace: true });
    }
  }, [
    folioByIdRes,
    folioIdParam,
    queryClient,
    reservationIdParam,
    setSearchParams,
  ]);

  const {
    reservations,
    total,
    isLoading: isReservationsLoading,
    refetchReservations,
    folioStatusMap,
    isSummariesError,
    refetchSummaries,
  } = useBillingReservationList({
    page: resTablePage,
    pageSize: resTablePageSize,
    search: resTableSearch,
    status: resTableStatus,
    isAccountant,
    hotelId: user?.hotelId,
    summariesEnabled: !selectedReservationId && !folioIdParam,
  });

  const handleSelectReservation = useCallback(
    (reservationId: string) => {
      setSearchParams({ reservationId });
    },
    [setSearchParams],
  );

  const handleBackToList = useCallback(() => {
    setSearchParams({});
  }, [setSearchParams]);

  const handleSearchChange = useCallback((val: string) => {
    setResTableSearch(val);
    setResTablePage(1);
  }, []);

  const handleStatusFilterChange = useCallback(
    (status: ReservationStatus | undefined) => {
      setResTableStatus(status);
      setResTablePage(1);
    },
    [],
  );

  const handlePageChange = useCallback((page: number, pageSize: number) => {
    setResTablePage(page);
    setResTablePageSize(pageSize);
  }, []);

  if (folioIdParam && !selectedReservationId && isFolioByIdLoading) {
    return (
      <Card
        style={{
          borderRadius: 8,
          textAlign: 'center',
          padding: '60px 20px',
          marginBottom: 16,
        }}
      >
        <Spin size="large" />
        <div
          style={{
            marginTop: 16,
            color: '#1b4d3e',
            fontWeight: 600,
            fontSize: 15,
          }}
        >
          Đang truy xuất thông tin Sổ công nợ Folio #{folioIdParam}...
        </div>
        <Text
          type="secondary"
          style={{ fontSize: 13, marginTop: 4, display: 'block' }}
        >
          Hệ thống đang đối chiếu dữ liệu hóa đơn và mở hồ sơ thanh toán tương
          ứng.
        </Text>
      </Card>
    );
  }

  if (folioIdParam && !selectedReservationId && folioByIdError) {
    return (
      <Card
        style={{
          borderRadius: 8,
          textAlign: 'center',
          padding: '40px 20px',
          marginBottom: 16,
        }}
      >
        <Alert
          type="error"
          showIcon
          title={`Không tìm thấy Sổ công nợ Folio #${folioIdParam}`}
          description="Mã hóa đơn / Folio không tồn tại trên hệ thống hoặc đã bị hủy. Vui lòng kiểm tra lại danh sách hoặc chọn đơn đặt phòng bên dưới."
          style={{
            maxWidth: 650,
            margin: '0 auto 20px auto',
            textAlign: 'left',
          }}
        />
        <Button
          type="primary"
          onClick={() => setSearchParams({}, { replace: true })}
        >
          ← Quay lại danh sách đơn đặt phòng
        </Button>
      </Card>
    );
  }

  if (!selectedReservationId) {
    return (
      <FolioReservationList
        isAccountant={isAccountant}
        reservations={reservations}
        total={total}
        page={resTablePage}
        pageSize={resTablePageSize}
        search={resTableSearch}
        statusFilter={resTableStatus}
        isLoading={isReservationsLoading}
        folioStatusMap={folioStatusMap}
        isSummariesError={isSummariesError}
        onSearchChange={handleSearchChange}
        onStatusFilterChange={handleStatusFilterChange}
        onPageChange={handlePageChange}
        onRefresh={() => void refetchReservations()}
        onRetrySummaries={() => void refetchSummaries()}
        onSelectReservation={handleSelectReservation}
      />
    );
  }

  return (
    <FolioDetailView
      key={selectedReservationId}
      selectedReservationId={selectedReservationId}
      reservationList={reservations}
      canOpenOrPay={canOpenOrPay}
      canSettleOrAdjust={canSettleOrAdjust}
      onBackToList={handleBackToList}
      onSwitchReservation={handleSelectReservation}
    />
  );
};
