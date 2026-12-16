import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { App as AntdApp, Button, Space, Typography } from 'antd';
import {
  HomeOutlined,
  LoginOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { reservationsApi } from '../../api/reservations.api.ts';
import { ResponsiveTabs as Tabs } from '../../components/responsive/ResponsiveTabs.tsx';
import { useHotelClock } from '../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../store/authStore.ts';
import type {
  ReservationDetailItem,
  ReservationSummaryItem,
} from '../../types/reservations.types.ts';
import {
  CheckinStayModal,
  type CheckinConfirmPayload,
} from './components/CheckinStayModal.tsx';
import { InHouseStaysTab } from './components/InHouseStaysTab.tsx';
import { PendingArrivalsTab } from './components/PendingArrivalsTab.tsx';
import { useCheckinMutation } from './hooks/useStaysMutations.tsx';
import {
  useArrivalReservations,
  useRoomsLookupForStays,
} from './hooks/useStaysQueries.ts';

const { Text, Title } = Typography;

export const StaysPage: React.FC = () => {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const hotelDate = useHotelClock()?.date;
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const reservationIdParam = searchParams.get('reservationId');
  const stayIdParam = searchParams.get('stayId');
  const scheduledDateParam = searchParams.get('scheduledCheckOutDate');
  const scheduledCheckOutDate =
    scheduledDateParam &&
    /^\d{4}-\d{2}-\d{2}$/.test(scheduledDateParam) &&
    dayjs(scheduledDateParam).format('YYYY-MM-DD') === scheduledDateParam
      ? scheduledDateParam
      : undefined;

  const activeTab: 'stays' | 'arrivals' =
    tabParam === 'arrivals' ? 'arrivals' : 'stays';

  const canWrite =
    user?.role === 'ADMIN' ||
    user?.role === 'MANAGER' ||
    user?.role === 'RECEPTIONIST';
  const isAccountant = user?.role === 'ACCOUNTANT';

  const [inHouseCount, setInHouseCount] = useState<number>(0);
  const [isCheckinModalOpen, setIsCheckinModalOpen] = useState(false);
  const [checkinReservation, setCheckinReservation] =
    useState<ReservationDetailItem | null>(null);

  const {
    arrivalReservations,
    isLoading: isLoadingArrivals,
    refetch: refetchArrivals,
  } = useArrivalReservations(
    activeTab === 'arrivals' || isCheckinModalOpen,
    hotelDate,
  );

  const allRoomsForCheckin = useRoomsLookupForStays(
    canWrite && isCheckinModalOpen,
  );

  const checkinMutation = useCheckinMutation(() => {
    setIsCheckinModalOpen(false);
    setCheckinReservation(null);
  });

  const handleOpenCheckinModal = useCallback(
    async (reservationSummary: ReservationSummaryItem) => {
      try {
        const res = await reservationsApi.getById(reservationSummary.id);
        setCheckinReservation(res.data);
        setIsCheckinModalOpen(true);
      } catch {
        appMessage.error('Không thể lấy chi tiết đơn đặt phòng!');
      }
    },
    [appMessage],
  );

  useEffect(() => {
    if (!reservationIdParam || !canWrite) return;
    let isMounted = true;
    reservationsApi
      .getById(reservationIdParam)
      .then((res) => {
        if (isMounted) {
          setCheckinReservation(res.data);
          setIsCheckinModalOpen(true);
        }
      })
      .catch(() => {
        if (isMounted) {
          appMessage.error('Không thể lấy chi tiết đơn đặt phòng!');
        }
      });
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('reservationId');
        return next;
      },
      { replace: true },
    );
    return () => {
      isMounted = false;
    };
  }, [reservationIdParam, canWrite, setSearchParams, appMessage]);

  const handleConfirmCheckin = useCallback(
    (payload: CheckinConfirmPayload) => {
      checkinMutation.mutate({
        reservationId: payload.reservationId,
        reservationRoomId: payload.reservationRoomId,
        data: {
          roomId: payload.roomId,
          notes: payload.notes || null,
        },
      });
    },
    [checkinMutation],
  );

  const clearScheduledDate = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('scheduledCheckOutDate');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const clearStayIdParam = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('stayId');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleRefresh = useCallback(() => {
    void queryClient.refetchQueries({ queryKey: ['stays', 'list'] });
    void refetchArrivals();
  }, [queryClient, refetchArrivals]);

  const tabItems = useMemo(
    () => [
      {
        key: 'stays',
        label: (
          <span>
            <HomeOutlined /> Danh sách Đang lưu trú & Lịch sử ({inHouseCount}{' '}
            đang ở)
          </span>
        ),
        children: (
          <InHouseStaysTab
            hotelDate={hotelDate}
            canWrite={canWrite}
            isAccountant={isAccountant}
            isActiveTab={activeTab === 'stays'}
            stayIdParam={stayIdParam}
            scheduledCheckOutDate={scheduledCheckOutDate}
            onClearScheduledDate={clearScheduledDate}
            onClearStayIdParam={clearStayIdParam}
            onInHouseCountChange={setInHouseCount}
          />
        ),
      },
      {
        key: 'arrivals',
        label: (
          <span>
            <LoginOutlined /> Quầy làm thủ tục Check-in (
            {arrivalReservations.length} đơn chờ)
          </span>
        ),
        children: (
          <PendingArrivalsTab
            arrivalReservations={arrivalReservations}
            isLoading={isLoadingArrivals}
            canWrite={canWrite}
            hotelDate={hotelDate}
            onOpenCheckin={handleOpenCheckinModal}
          />
        ),
      },
    ],
    [
      activeTab,
      arrivalReservations,
      canWrite,
      clearScheduledDate,
      clearStayIdParam,
      handleOpenCheckinModal,
      hotelDate,
      inHouseCount,
      isAccountant,
      isLoadingArrivals,
      scheduledCheckOutDate,
      stayIdParam,
    ],
  );

  return (
    <div style={{ padding: '0 0 24px 0' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
            Quản lý Lưu trú & Check-in / Check-out
          </Title>
          <Text type="secondary">
            Gán phòng sẵn sàng khi khách nhận phòng, theo dõi khách đang lưu
            trú, đổi phòng và trả phòng
          </Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            Làm mới
          </Button>
        </Space>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setSearchParams({ tab: key })}
        items={tabItems}
      />

      <CheckinStayModal
        open={isCheckinModalOpen}
        hotelDate={hotelDate}
        reservation={checkinReservation}
        allRoomsList={allRoomsForCheckin}
        confirmLoading={checkinMutation.isPending}
        onCancel={() => {
          setIsCheckinModalOpen(false);
          setCheckinReservation(null);
        }}
        onConfirm={handleConfirmCheckin}
      />
    </div>
  );
};

export default StaysPage;
