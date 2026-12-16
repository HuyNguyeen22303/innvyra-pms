import { useCallback, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { reportConfigKey, reportsApi } from '../../../api/reports.api.ts';
import { reservationsApi } from '../../../api/reservations.api.ts';
import { staysApi } from '../../../api/stays.api.ts';
import type { StaySummaryItem } from '../../../types/stays.types.ts';

export const DASHBOARD_PAGE_SIZE = 5;
const SCHEDULE_MAX_DAYS = 7;

export function useFrontDeskDashboard(hotelDate: string) {
  const [dateOverride, setDateOverride] = useState<Dayjs | null>(null);
  const selectedDate = dateOverride ?? dayjs(hotelDate);
  const dateStr = selectedDate.format('YYYY-MM-DD');
  const isSelectedDateToday = dateStr === hotelDate;

  const [arrivalsPage, setArrivalsPage] = useState(1);
  const [inHousePage, setInHousePage] = useState(1);

  const todayDashboard = useQuery({
    queryKey: ['report-dashboard', hotelDate],
    queryFn: () => reportsApi.getDashboard({ date: hotelDate }),
    staleTime: 30000,
  });

  const selectedDashboard = useQuery({
    queryKey: ['report-dashboard', dateStr],
    queryFn: () => reportsApi.getDashboard({ date: dateStr }),
    enabled: !isSelectedDateToday,
    staleTime: 30000,
  });

  const dashboard = isSelectedDateToday ? todayDashboard : selectedDashboard;
  const dashboardData = dashboard.data?.data;

  const dueStays = useQuery({
    queryKey: ['stays', 'dashboard-due', hotelDate],
    queryFn: ({ signal }) =>
      staysApi.getAll(
        {
          status: 'CHECKED_IN',
          scheduledCheckOutDate: hotelDate,
          limit: DASHBOARD_PAGE_SIZE,
        },
        signal,
      ),
    staleTime: 30000,
  });

  const reportConfig = useQuery({
    queryKey: reportConfigKey,
    queryFn: ({ signal }) => reportsApi.getConfig(signal),
  });

  const scheduleDays =
    reportConfig.data && Math.min(SCHEDULE_MAX_DAYS, reportConfig.data.maxDays);
  const scheduleEnd = scheduleDays
    ? dayjs(hotelDate).add(scheduleDays, 'day').format('YYYY-MM-DD')
    : hotelDate;

  const schedule = useQuery({
    queryKey: ['report-reservations', hotelDate, scheduleEnd, 'day'],
    queryFn: () =>
      reportsApi.getReservations({
        startDate: hotelDate,
        endDate: scheduleEnd,
        groupBy: 'day',
      }),
    enabled: Boolean(scheduleDays),
    staleTime: 30000,
  });

  const refreshSchedule = useCallback(async () => {
    const next = await reportConfig.refetch();
    if (
      !next.isError &&
      next.data &&
      Math.min(SCHEDULE_MAX_DAYS, next.data.maxDays) === scheduleDays
    ) {
      await schedule.refetch();
    }
  }, [reportConfig, schedule, scheduleDays]);

  const {
    data: arrivalsList = [],
    isFetching: isArrivalsLoading,
    error: arrivalsError,
    refetch: refetchArrivals,
  } = useQuery({
    queryKey: ['dashboard-arrivals', dateStr],
    queryFn: () => reservationsApi.getPendingArrivals(dateStr),
    staleTime: 30000,
  });

  const {
    data: inHouseRes,
    isFetching: isInHouseLoading,
    isPlaceholderData: isInHousePlaceholder,
    error: inHouseError,
    refetch: refetchInHouse,
  } = useQuery({
    queryKey: ['stays', 'dashboard-in-house', inHousePage],
    queryFn: ({ signal }) =>
      staysApi.getAll(
        {
          status: 'CHECKED_IN',
          page: inHousePage,
          limit: DASHBOARD_PAGE_SIZE,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
    staleTime: 30000,
  });

  const inHouseList: StaySummaryItem[] = inHouseRes?.data.items ?? [];
  const inHouseTotal = inHouseRes?.data.pagination.total;
  const lastInHousePage = Math.max(
    1,
    inHouseRes?.data.pagination.totalPages ?? 1,
  );
  if (inHouseRes && !isInHousePlaceholder && inHousePage > lastInHousePage) {
    setInHousePage(lastInHousePage);
  }

  const handleDateChange = useCallback(
    (val: Dayjs | null) => {
      if (!val) return;
      setDateOverride(
        val.format('YYYY-MM-DD') === hotelDate ? null : val.startOf('day'),
      );
      setArrivalsPage(1);
    },
    [hotelDate],
  );

  const refreshAll = useCallback(() => {
    void Promise.all([
      todayDashboard.refetch(),
      ...(!isSelectedDateToday ? [selectedDashboard.refetch()] : []),
      dueStays.refetch(),
      refetchArrivals(),
      refetchInHouse(),
      refreshSchedule(),
    ]);
  }, [
    dueStays,
    isSelectedDateToday,
    refetchArrivals,
    refetchInHouse,
    refreshSchedule,
    selectedDashboard,
    todayDashboard,
  ]);

  return {
    selectedDate,
    isSelectedDateToday,
    handleDateChange,
    todayDashboard,
    dashboard,
    dashboardData,
    dueStays,
    reportConfig,
    scheduleDays,
    schedule,
    refreshSchedule,
    arrivalsList,
    isArrivalsLoading,
    arrivalsError,
    arrivalsPage,
    setArrivalsPage,
    inHouseList,
    inHouseTotal,
    isInHouseLoading,
    inHouseError,
    inHousePage,
    setInHousePage,
    refreshAll,
  };
}
