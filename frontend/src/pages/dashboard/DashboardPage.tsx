import React, { Suspense, lazy } from 'react';
import { Alert, Spin } from 'antd';
import { useHotelClock } from '../../hooks/useHotelClock.ts';
import { useAuthStore } from '../../store/authStore.ts';
import { DashboardHeader } from './components/DashboardHeader.tsx';

const FrontDeskDashboard = lazy(
  () => import('./components/FrontDeskDashboard.tsx'),
);
const AccountantDashboard = lazy(
  () => import('./components/AccountantDashboard.tsx'),
);
const OperationsDashboard = lazy(
  () => import('./components/OperationsDashboard.tsx'),
);

const FRONT_DESK_ROLES = new Set(['ADMIN', 'MANAGER', 'RECEPTIONIST']);

const noop = () => {};

const dashboardFallback = (
  <div style={{ textAlign: 'center', padding: 60 }}>
    <Spin size="large" />
  </div>
);

export const DashboardPage: React.FC = () => {
  const clock = useHotelClock();
  const userRole = useAuthStore((state) => state.user?.role || '');

  if (!clock) {
    return (
      <Alert
        type="error"
        title="Chưa xác định được múi giờ khách sạn"
        showIcon
      />
    );
  }

  let content: React.ReactNode;
  if (FRONT_DESK_ROLES.has(userRole)) {
    content = <FrontDeskDashboard hotelDate={clock.date} />;
  } else if (userRole === 'ACCOUNTANT') {
    content = <AccountantDashboard hotelDate={clock.date} />;
  } else if (userRole === 'HOUSEKEEPING') {
    content = <OperationsDashboard hotelDate={clock.date} mode="housekeeping" />;
  } else if (userRole === 'TECHNICIAN') {
    content = <OperationsDashboard hotelDate={clock.date} mode="technician" />;
  } else {
    content = <DashboardHeader onRefresh={noop} />;
  }

  return (
    <div style={{ padding: '4px 0' }}>
      <Suspense fallback={dashboardFallback}>{content}</Suspense>
    </div>
  );
};
