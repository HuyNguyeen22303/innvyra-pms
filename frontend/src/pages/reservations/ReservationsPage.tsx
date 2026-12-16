import React, { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Space, Spin, Typography } from 'antd';
import {
  CalendarOutlined,
  PlusOutlined,
  ReloadOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import { PaymentQrModal } from '../../components/payments/PaymentQrModal.tsx';
import { ResponsiveTabs as Tabs } from '../../components/responsive/ResponsiveTabs.tsx';
import { useHotelClock } from '../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../store/authStore.ts';
import { CreateReservationTab } from './components/CreateReservationTab.tsx';
import { ReservationListTab } from './components/ReservationListTab.tsx';
import type { QrBookingRequest } from './reservations.constants.ts';

const { Text, Title } = Typography;

export const ReservationsPage: React.FC = () => {
  const clock = useHotelClock();
  if (!clock) {
    return (
      <Alert
        type="error"
        showIcon
        title="Chưa xác định được múi giờ khách sạn"
      />
    );
  }
  return <Reservations hotelDate={clock.date} />;
};

const Reservations: React.FC<{ hotelDate: string }> = ({ hotelDate }) => {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const canWrite =
    user?.role === 'ADMIN' ||
    user?.role === 'MANAGER' ||
    user?.role === 'RECEPTIONIST';
  const isAccountant = user?.role === 'ACCOUNTANT';

  const [activeTab, setActiveTab] = useState<'list' | 'create'>('list');
  const [listTotal, setListTotal] = useState<number>(0);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [qrBooking, setQrBooking] = useState<QrBookingRequest | null>(null);

  const handleCreated = useCallback((qrRequest: QrBookingRequest | null) => {
    if (qrRequest) setQrBooking(qrRequest);
    setActiveTab('list');
  }, []);

  const handleRefresh = useCallback(() => {
    void queryClient.refetchQueries({ queryKey: ['reservations'] });
    void queryClient.refetchQueries({
      queryKey: ['roomAvailability'],
      type: 'active',
    });
  }, [queryClient]);

  const tabItems = useMemo(
    () => [
      {
        key: 'list',
        label: (
          <span>
            <CalendarOutlined /> Danh sách Đơn đặt phòng ({listTotal})
          </span>
        ),
        children: (
          <ReservationListTab
            hotelDate={hotelDate}
            canWrite={canWrite}
            isAccountant={isAccountant}
            onTotalChange={setListTotal}
            onUpdatingChange={setIsUpdating}
            onOpenQr={setQrBooking}
          />
        ),
      },
      ...(canWrite
        ? [
            {
              key: 'create',
              label: (
                <span>
                  <ShoppingCartOutlined /> Tra cứu Phòng trống & Đặt phòng Mới
                </span>
              ),
              children: (
                <CreateReservationTab
                  hotelDate={hotelDate}
                  onCreated={handleCreated}
                />
              ),
            },
          ]
        : []),
    ],
    [canWrite, handleCreated, hotelDate, isAccountant, listTotal],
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
            Quản lý Đặt phòng
          </Title>
          <Text type="secondary">
            Tra cứu tình trạng phòng trống thời gian thực, tạo đơn đặt phòng mới
            và quản lý vòng đời đơn
          </Text>
        </div>
        <Space>
          {isUpdating && (
            <Space size={6} role="status" aria-live="polite">
              <Spin size="small" spinning />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Đang cập nhật kết quả…
              </Text>
            </Space>
          )}
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            Làm mới
          </Button>
          {canWrite && (
            <Button
              type="primary"
              icon={
                activeTab === 'list' ? <PlusOutlined /> : <CalendarOutlined />
              }
              onClick={() =>
                setActiveTab(activeTab === 'list' ? 'create' : 'list')
              }
            >
              {activeTab === 'list'
                ? 'Tạo Đặt phòng Mới'
                : 'Quay lại Danh sách'}
            </Button>
          )}
        </Space>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as 'list' | 'create')}
        items={tabItems}
      />

      {qrBooking && (
        <PaymentQrModal
          key={qrBooking.id}
          reservationId={qrBooking.id}
          initialAmount={qrBooking.amount}
          autoCreate={qrBooking.autoCreate}
          allowDeposit={qrBooking.allowDeposit}
          initialType={qrBooking.initialType}
          onClose={() => setQrBooking(null)}
        />
      )}
    </div>
  );
};

export default ReservationsPage;
