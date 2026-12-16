import React from 'react';
import { Card, Col, Row, Select } from 'antd';
import { SearchOutlined, UserOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveRangePicker as RangePicker } from '../../../components/responsive/ResponsiveRangePicker.tsx';
import type {
  BookingSource,
  ReservationStatus,
} from '../../../types/reservations.types.ts';
import {
  BOOKING_SOURCE_FILTER_OPTIONS,
  RESERVATION_STATUS_FILTER_OPTIONS,
} from '../reservations.constants.ts';

export interface ReservationFilterBarProps {
  isAccountant: boolean;
  onCodePendingChange: (pending: boolean) => void;
  onGuestPendingChange: (pending: boolean) => void;
  searchCode: string;
  setSearchCode: (val: string) => void;
  guestSearch: string;
  setGuestSearch: (val: string) => void;
  statusFilter: ReservationStatus | undefined;
  setStatusFilter: (val: ReservationStatus | undefined) => void;
  sourceFilter: BookingSource | undefined;
  setSourceFilter: (val: BookingSource | undefined) => void;
  dateRangeFilter: [Dayjs | null, Dayjs | null] | null;
  setDateRangeFilter: (val: [Dayjs | null, Dayjs | null] | null) => void;
}

export const ReservationFilterBar: React.FC<ReservationFilterBarProps> =
  React.memo(
    ({
      isAccountant,
      onCodePendingChange,
      onGuestPendingChange,
      searchCode,
      setSearchCode,
      guestSearch,
      setGuestSearch,
      statusFilter,
      setStatusFilter,
      sourceFilter,
      setSourceFilter,
      dateRangeFilter,
      setDateRangeFilter,
    }) => (
      <Card size="small" style={{ marginBottom: 16, borderRadius: 8 }}>
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={12} md={6}>
            <DebouncedSearchInput
              placeholder="Mã đặt phòng (VD: RES-...)"
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={searchCode}
              onChange={(val) => setSearchCode(val)}
              onPendingChange={onCodePendingChange}
              clearImmediately
              allowClear
            />
          </Col>
          {!isAccountant && (
            <Col xs={24} sm={12} md={5}>
              <DebouncedSearchInput
                placeholder="Tên khách hàng"
                prefix={<UserOutlined style={{ color: '#bfbfbf' }} />}
                value={guestSearch}
                onChange={(val) => setGuestSearch(val)}
                onPendingChange={onGuestPendingChange}
                clearImmediately
                allowClear
              />
            </Col>
          )}
          <ResponsiveFilters
            activeCount={
              [statusFilter, sourceFilter, dateRangeFilter].filter(Boolean).length
            }
            onReset={() => {
              setStatusFilter(undefined);
              setSourceFilter(undefined);
              setDateRangeFilter(null);
            }}
          >
            <Col xs={24} sm={12} md={isAccountant ? 6 : 4}>
              <Select<ReservationStatus | 'ALL' | undefined>
                placeholder="Trạng thái"
                style={{ width: '100%' }}
                value={statusFilter}
                onChange={(val) =>
                  setStatusFilter(!val || val === 'ALL' ? undefined : val)
                }
                allowClear
                options={RESERVATION_STATUS_FILTER_OPTIONS}
              />
            </Col>
            <Col xs={24} sm={12} md={isAccountant ? 6 : 4}>
              <Select<BookingSource | 'ALL' | undefined>
                placeholder="Kênh đặt"
                style={{ width: '100%' }}
                value={sourceFilter}
                onChange={(val) =>
                  setSourceFilter(!val || val === 'ALL' ? undefined : val)
                }
                allowClear
                options={BOOKING_SOURCE_FILTER_OPTIONS}
              />
            </Col>
            <Col xs={24} sm={12} md={5}>
              <RangePicker
                placeholder={['Check-in từ', 'đến']}
                style={{ width: '100%' }}
                value={dateRangeFilter}
                onChange={(dates) => setDateRangeFilter(dates)}
                format="DD/MM/YYYY"
              />
            </Col>
          </ResponsiveFilters>
        </Row>
      </Card>
    ),
  );
