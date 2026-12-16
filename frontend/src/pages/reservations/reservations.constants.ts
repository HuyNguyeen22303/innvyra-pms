import dayjs from 'dayjs';
import type {
  BookingSource,
  ReservationStatus,
} from '../../types/reservations.types.ts';

export interface QrBookingRequest {
  id: string;
  amount?: string;
  autoCreate?: boolean;
  allowDeposit?: boolean;
  initialType?: 'DEPOSIT' | 'PAYMENT';
}

const VIETNAMESE_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

export function formatDayOfWeek(dateStr: string): string {
  const dayIndex = dayjs(dateStr).day();
  return VIETNAMESE_WEEKDAYS[dayIndex] || '';
}

export const BOOKING_SOURCE_LABELS: Record<
  BookingSource,
  { text: string; color: string }
> = {
  DIRECT: { text: 'Trực tiếp', color: 'blue' },
  PHONE: { text: 'Điện thoại', color: 'cyan' },
  EMAIL: { text: 'Email', color: 'geekblue' },
  WALK_IN: { text: 'Khách vãng lai', color: 'gold' },
  AGENT: { text: 'Đại lý / OTA', color: 'purple' },
  OTHER: { text: 'Nguồn khác', color: 'default' },
};

export const STATUS_CONFIG: Record<
  ReservationStatus,
  {
    text: string;
    color: string;
    badgeStatus: 'processing' | 'success' | 'error' | 'default' | 'warning';
  }
> = {
  CONFIRMED: {
    text: 'Đã xác nhận',
    color: 'processing',
    badgeStatus: 'processing',
  },
  CHECKED_IN: {
    text: 'Đang lưu trú',
    color: 'success',
    badgeStatus: 'success',
  },
  PARTIALLY_CHECKED_IN: {
    text: 'Nhận 1 phần',
    color: 'cyan',
    badgeStatus: 'processing',
  },
  CHECKED_OUT: {
    text: 'Đã trả phòng',
    color: 'purple',
    badgeStatus: 'default',
  },
  CANCELLED: { text: 'Đã hủy', color: 'error', badgeStatus: 'error' },
  NO_SHOW: { text: 'Vắng mặt', color: 'warning', badgeStatus: 'warning' },
};

export const RESERVATION_STATUS_FILTER_OPTIONS: Array<{
  label: string;
  value: ReservationStatus | 'ALL';
}> = [
  { label: 'Tất cả trạng thái', value: 'ALL' },
  { label: 'Đã xác nhận', value: 'CONFIRMED' },
  { label: 'Đang lưu trú', value: 'CHECKED_IN' },
  { label: 'Nhận phòng một phần', value: 'PARTIALLY_CHECKED_IN' },
  { label: 'Đã trả phòng', value: 'CHECKED_OUT' },
  { label: 'Đã hủy', value: 'CANCELLED' },
  { label: 'Không đến (No-show)', value: 'NO_SHOW' },
];

export const BOOKING_SOURCE_OPTIONS: Array<{
  label: string;
  value: BookingSource;
}> = [
  { label: 'Trực tiếp', value: 'DIRECT' },
  { label: 'Điện thoại', value: 'PHONE' },
  { label: 'Email', value: 'EMAIL' },
  { label: 'Khách vãng lai', value: 'WALK_IN' },
  { label: 'Đại lý / OTA', value: 'AGENT' },
  { label: 'Khác', value: 'OTHER' },
];

export const BOOKING_SOURCE_FILTER_OPTIONS: Array<{
  label: string;
  value: BookingSource | 'ALL';
}> = [{ label: 'Tất cả nguồn', value: 'ALL' }, ...BOOKING_SOURCE_OPTIONS];
