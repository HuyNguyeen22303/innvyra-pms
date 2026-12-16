import dayjs from 'dayjs';
import type { StayStatus, StaySummaryItem } from '../../types/stays.types.ts';

const WEEKDAY_LABELS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

export interface FormattedTimestamp {
  text: string;
  weekday: string;
}

/**
 * Parse a timestamp once and return both the display string and its weekday,
 * avoiding creating multiple dayjs instances per table cell render.
 */
export function formatStayTimestamp(iso: string): FormattedTimestamp {
  const d = dayjs(iso);
  return {
    text: d.format('DD/MM/YYYY HH:mm'),
    weekday: WEEKDAY_LABELS[d.day()] ?? '',
  };
}

export interface StayRow extends StaySummaryItem {
  checkinText: string;
  checkinWeekday: string;
  checkoutText: string;
  checkoutWeekday: string;
}

export const STAY_STATUS_CONFIG: Record<
  StayStatus,
  {
    text: string;
    color: string;
    badgeStatus: 'processing' | 'success' | 'default';
  }
> = {
  CHECKED_IN: { text: 'Đang lưu trú', color: 'green', badgeStatus: 'success' },
  CHECKED_OUT: {
    text: 'Đã trả phòng',
    color: 'purple',
    badgeStatus: 'default',
  },
};

export const STAY_STATUS_FILTER_OPTIONS: Array<{
  label: string;
  value: StayStatus | 'ALL';
}> = [
  { label: 'Tất cả trạng thái', value: 'ALL' },
  { label: 'Đang lưu trú', value: 'CHECKED_IN' },
  { label: 'Đã trả phòng', value: 'CHECKED_OUT' },
];
