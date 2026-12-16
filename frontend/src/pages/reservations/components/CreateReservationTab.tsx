import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  ConfigProvider,
  Descriptions,
  Divider,
  Empty,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  HomeOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { BookingGuestPicker } from '../../../components/guests/BookingGuestPicker.tsx';
import { ResponsiveRangePicker as RangePicker } from '../../../components/responsive/ResponsiveRangePicker.tsx';
import type {
  BookingSource,
  CreateReservationDto,
} from '../../../types/reservations.types.ts';
import type { RoomTypeItem } from '../../../types/rooms.types.ts';
import {
  bookingDepositPayload,
  bookingRoomCharge,
  emptyBookingDeposit,
} from '../../../utils/bookingWorkflow.ts';
import { formatVndCurrency as formatCurrency } from '../../../utils/currency.ts';
import { BookingDepositFields } from '../BookingDepositFields.tsx';
import {
  useCreateReservationMutation,
  useRoomAvailability,
} from '../hooks/useCreateReservation.tsx';
import { useRoomTypesLookup } from '../hooks/useReservationLookups.ts';
import {
  BOOKING_SOURCE_OPTIONS,
  type QrBookingRequest,
} from '../reservations.constants.ts';
import { BookingNotesInput } from './BookingNotesInput.tsx';

const { Text, Title } = Typography;

export interface CreateReservationTabProps {
  hotelDate: string;
  onCreated: (qrRequest: QrBookingRequest | null) => void;
}

export const CreateReservationTab: React.FC<CreateReservationTabProps> =
  React.memo(({ hotelDate, onCreated }) => {
    const { message: appMessage } = AntdApp.useApp();

    const [availDateRange, setAvailDateRange] = useState<[Dayjs, Dayjs]>(() => [
      dayjs(hotelDate).add(1, 'day'),
      dayjs(hotelDate).add(2, 'day'),
    ]);
    const [adultsCount, setAdultsCount] = useState<number>(2);
    const [childrenCount, setChildrenCount] = useState<number>(0);
    const [hasSearchedAvail, setHasSearchedAvail] = useState<boolean>(false);

    const [selectedRoomsMap, setSelectedRoomsMap] = useState<
      Record<string, { quantity: number; adults: number; children: number }>
    >({});

    const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null);
    const [initialDeposit, setInitialDeposit] = useState(emptyBookingDeposit);
    const [selectedSource, setSelectedSource] =
      useState<BookingSource>('DIRECT');
    const bookingNotesRef = useRef<string>('');
    const [bookingNotesResetKey, setBookingNotesResetKey] = useState<number>(0);

    const roomTypesList = useRoomTypesLookup(true);
    const roomTypeById = useMemo(
      () => new Map<string, RoomTypeItem>(roomTypesList.map((t) => [t.id, t])),
      [roomTypesList],
    );

    const {
      availableRooms,
      isLoading: isLoadingAvailability,
      refetch: refetchAvailability,
    } = useRoomAvailability(availDateRange, adultsCount, childrenCount);

    const handleSearchAvailability = useCallback(() => {
      if (!availDateRange || !availDateRange[0] || !availDateRange[1]) {
        appMessage.warning('Vui lòng chọn khoảng thời gian nhận và trả phòng!');
        return;
      }
      if (
        availDateRange[1].isSame(availDateRange[0], 'day') ||
        availDateRange[1].isBefore(availDateRange[0])
      ) {
        appMessage.error('Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm!');
        return;
      }
      setHasSearchedAvail(true);
      setSelectedRoomsMap({});
      void refetchAvailability();
    }, [appMessage, availDateRange, refetchAvailability]);

    const totalNightsStay = useMemo(() => {
      if (!availDateRange[0] || !availDateRange[1]) return 1;
      return Math.max(1, availDateRange[1].diff(availDateRange[0], 'day'));
    }, [availDateRange]);

    const calculatedTotalAmount = useMemo(() => {
      let total = 0;
      Object.entries(selectedRoomsMap).forEach(([typeId, config]) => {
        if (config.quantity > 0) {
          const item = availableRooms.find((r) => r.roomTypeId === typeId);
          if (item) {
            const pricePerRoom = parseFloat(item.estimatedTotalPerRoom) || 0;
            total += pricePerRoom * config.quantity;
          }
        }
      });
      return total;
    }, [selectedRoomsMap, availableRooms]);

    const totalSelectedRoomsCount = useMemo(
      () =>
        Object.values(selectedRoomsMap).reduce(
          (sum, item) => sum + (item.quantity || 0),
          0,
        ),
      [selectedRoomsMap],
    );

    const maximumDeposit = useMemo(
      () => bookingRoomCharge(selectedRoomsMap, availableRooms, totalNightsStay),
      [selectedRoomsMap, availableRooms, totalNightsStay],
    );

    const {
      submitBooking,
      retryUncertainBooking,
      isCreatingReservation,
      bookingUncertain,
    } = useCreateReservationMutation({
      onSuccess: (qrRequest) => {
        setInitialDeposit(emptyBookingDeposit());
        setSelectedRoomsMap({});
        setSelectedGuestId(null);
        bookingNotesRef.current = '';
        setBookingNotesResetKey((k) => k + 1);
        onCreated(qrRequest);
      },
    });

    const handleCreateReservation = useCallback(() => {
      if (retryUncertainBooking()) return;
      if (!selectedGuestId) {
        appMessage.warning('Vui lòng chọn khách hàng đặt phòng!');
        return;
      }
      if (totalSelectedRoomsCount === 0) {
        appMessage.warning('Vui lòng chọn ít nhất 1 phòng còn trống!');
        return;
      }

      const roomsPayload = Object.entries(selectedRoomsMap)
        .filter(([, config]) => config.quantity > 0)
        .map(([roomTypeId, config]) => ({
          roomTypeId,
          quantity: config.quantity,
          adults: config.adults,
          children: config.children,
        }));

      if (roomsPayload.length === 0) {
        appMessage.warning('Vui lòng chọn phòng để đặt!');
        return;
      }

      let deposit: CreateReservationDto['initialDeposit'];
      try {
        deposit = bookingDepositPayload(initialDeposit, maximumDeposit);
      } catch (error) {
        appMessage.warning(
          error instanceof Error
            ? error.message
            : 'Kiểm tra lại thông tin cọc',
        );
        return;
      }

      const payload: CreateReservationDto = {
        guestId: selectedGuestId,
        checkInDate: availDateRange[0].format('YYYY-MM-DD'),
        checkOutDate: availDateRange[1].format('YYYY-MM-DD'),
        rooms: roomsPayload,
        bookingSource: selectedSource,
        notes: bookingNotesRef.current.trim() || null,
        ...(deposit ? { initialDeposit: deposit } : {}),
      };
      const qrDepositAmount =
        initialDeposit.enabled &&
        initialDeposit.paymentMethod === 'BANK_TRANSFER' &&
        initialDeposit.useQr
          ? (initialDeposit.amount ?? undefined)
          : undefined;
      submitBooking(payload, qrDepositAmount);
    }, [
      appMessage,
      availDateRange,
      initialDeposit,
      maximumDeposit,
      retryUncertainBooking,
      selectedGuestId,
      selectedRoomsMap,
      selectedSource,
      submitBooking,
      totalSelectedRoomsCount,
    ]);

    return (
      <>
        {bookingUncertain && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            title="Chưa xác định được kết quả đặt phòng"
            description="Giữ nguyên lần xác nhận trước. Bấm kiểm tra để gửi lại cùng yêu cầu, tránh tạo trùng đơn hoặc cọc."
            action={
              <Button
                loading={isCreatingReservation}
                onClick={handleCreateReservation}
              >
                Kiểm tra kết quả / Thử lại
              </Button>
            }
          />
        )}
        <ConfigProvider
          componentDisabled={isCreatingReservation || bookingUncertain}
        >
          <div
            style={{
              pointerEvents: bookingUncertain ? 'none' : undefined,
              opacity: bookingUncertain ? 0.65 : 1,
            }}
          >
            <Card
              title={
                <Space>
                  <SearchOutlined style={{ color: '#1677ff' }} />
                  <span>1. Tra cứu tình trạng phòng trống thời gian thực</span>
                </Space>
              }
              style={{ marginBottom: 16, borderRadius: 8 }}
            >
              <Row gutter={[16, 16]} align="bottom">
                <Col xs={24} sm={12} md={8}>
                  <Text strong style={{ display: 'block', marginBottom: 6 }}>
                    Khoảng ngày lưu trú (Check-in - Check-out):
                  </Text>
                  <RangePicker
                    style={{ width: '100%' }}
                    value={availDateRange}
                    onChange={(dates) => {
                      if (dates && dates[0] && dates[1]) {
                        setAvailDateRange([dates[0], dates[1]]);
                      }
                    }}
                    format="DD/MM/YYYY"
                    allowClear={false}
                    disabledDate={(current) =>
                      current.format('YYYY-MM-DD') < hotelDate
                    }
                  />
                </Col>
                <Col xs={12} sm={6} md={4}>
                  <Text strong style={{ display: 'block', marginBottom: 6 }}>
                    Người lớn / phòng:
                  </Text>
                  <InputNumber
                    min={1}
                    max={10}
                    value={adultsCount}
                    onChange={(val) => setAdultsCount(val || 1)}
                    style={{ width: '100%' }}
                  />
                </Col>
                <Col xs={12} sm={6} md={4}>
                  <Text strong style={{ display: 'block', marginBottom: 6 }}>
                    Trẻ em / phòng:
                  </Text>
                  <InputNumber
                    min={0}
                    max={10}
                    value={childrenCount}
                    onChange={(val) => setChildrenCount(val || 0)}
                    style={{ width: '100%' }}
                  />
                </Col>
                <Col xs={24} sm={12} md={8}>
                  <Button
                    type="primary"
                    icon={<SearchOutlined />}
                    onClick={handleSearchAvailability}
                    loading={isLoadingAvailability}
                    style={{ width: '100%' }}
                  >
                    Kiểm tra Tồn phòng ({totalNightsStay} đêm)
                  </Button>
                </Col>
              </Row>
            </Card>

            {hasSearchedAvail && (
              <Card
                title={
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Space>
                      <HomeOutlined style={{ color: '#52c41a' }} />
                      <span>
                        2. Chọn hạng phòng (
                        {availDateRange[0].format('DD/MM/YYYY')} -{' '}
                        {availDateRange[1].format('DD/MM/YYYY')} •{' '}
                        {totalNightsStay} đêm)
                      </span>
                    </Space>
                    <Tag color="blue">
                      Đã chọn: {totalSelectedRoomsCount} phòng
                    </Tag>
                  </div>
                }
                style={{ marginBottom: 16, borderRadius: 8 }}
              >
                {isLoadingAvailability ? (
                  <div style={{ textAlign: 'center', padding: '40px 0' }}>
                    <Spin
                      size="large"
                      description="Đang kiểm tra dữ liệu phòng trống..."
                    />
                  </div>
                ) : availableRooms.length === 0 ? (
                  <Empty description="Rất tiếc, không còn hạng phòng nào phù hợp trong khoảng thời gian này hoặc đã vượt quá sức chứa!" />
                ) : (
                  <Row gutter={[16, 16]}>
                    {availableRooms.map((item) => {
                      const selected = selectedRoomsMap[item.roomTypeId] || {
                        quantity: 0,
                        adults: adultsCount,
                        children: childrenCount,
                      };
                      const isAvailable = item.availableRooms > 0;
                      const matchingType = roomTypeById.get(item.roomTypeId);

                      return (
                        <Col xs={24} md={12} lg={8} key={item.roomTypeId}>
                          <Card
                            size="small"
                            variant="outlined"
                            style={{
                              borderRadius: 8,
                              borderColor:
                                selected.quantity > 0 ? '#1677ff' : '#f0f0f0',
                              backgroundColor:
                                selected.quantity > 0 ? '#f0f7ff' : '#fff',
                              transition: 'all 0.3s ease',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                              }}
                            >
                              <div>
                                <Text strong style={{ fontSize: 16 }}>
                                  {item.roomTypeName}
                                </Text>
                                {matchingType && (
                                  <div
                                    style={{ fontSize: 12, color: '#8c8c8c' }}
                                  >
                                    Tối đa {matchingType.maxAdults} người lớn,{' '}
                                    {matchingType.maxChildren} trẻ em
                                  </div>
                                )}
                              </div>
                              {isAvailable ? (
                                <Tag color="green">
                                  Còn {item.availableRooms} phòng
                                </Tag>
                              ) : (
                                <Tag color="red">Hết phòng</Tag>
                              )}
                            </div>

                            <Divider style={{ margin: '10px 0' }} />

                            <Row
                              justify="space-between"
                              align="middle"
                              style={{ marginBottom: 8 }}
                            >
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                Giá gốc / đêm:
                              </Text>
                              <Text strong>
                                {formatCurrency(item.basePrice)}
                              </Text>
                            </Row>

                            <Row
                              justify="space-between"
                              align="middle"
                              style={{ marginBottom: 12 }}
                            >
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                Dự toán ({totalNightsStay} đêm / phòng):
                              </Text>
                              <Text strong style={{ color: '#389e0d' }}>
                                {formatCurrency(item.estimatedTotalPerRoom)}
                              </Text>
                            </Row>

                            {isAvailable ? (
                              <div
                                style={{
                                  background:
                                    selected.quantity > 0
                                      ? '#e6f4ff'
                                      : '#fafafa',
                                  padding: 10,
                                  borderRadius: 6,
                                }}
                              >
                                <Row gutter={8} align="middle">
                                  <Col span={12}>
                                    <Text style={{ fontSize: 12 }}>
                                      Số lượng phòng:
                                    </Text>
                                  </Col>
                                  <Col span={12}>
                                    <InputNumber
                                      min={0}
                                      max={item.availableRooms}
                                      value={selected.quantity}
                                      onChange={(qty) => {
                                        setSelectedRoomsMap((prev) => ({
                                          ...prev,
                                          [item.roomTypeId]: {
                                            ...selected,
                                            quantity: qty || 0,
                                          },
                                        }));
                                      }}
                                      style={{ width: '100%' }}
                                    />
                                  </Col>
                                </Row>
                                {selected.quantity > 0 && (
                                  <>
                                    <Row
                                      gutter={8}
                                      align="middle"
                                      style={{ marginTop: 8 }}
                                    >
                                      <Col span={12}>
                                        <Text style={{ fontSize: 12 }}>
                                          Người lớn / phòng:
                                        </Text>
                                      </Col>
                                      <Col span={12}>
                                        <InputNumber
                                          min={1}
                                          max={matchingType?.maxAdults || 10}
                                          value={selected.adults}
                                          onChange={(ad) => {
                                            setSelectedRoomsMap((prev) => ({
                                              ...prev,
                                              [item.roomTypeId]: {
                                                ...selected,
                                                adults: ad || 1,
                                              },
                                            }));
                                          }}
                                          style={{ width: '100%' }}
                                        />
                                      </Col>
                                    </Row>
                                    <Row
                                      gutter={8}
                                      align="middle"
                                      style={{ marginTop: 8 }}
                                    >
                                      <Col span={12}>
                                        <Text style={{ fontSize: 12 }}>
                                          Trẻ em / phòng:
                                        </Text>
                                      </Col>
                                      <Col span={12}>
                                        <InputNumber
                                          min={0}
                                          max={matchingType?.maxChildren || 10}
                                          value={selected.children}
                                          onChange={(ch) => {
                                            setSelectedRoomsMap((prev) => ({
                                              ...prev,
                                              [item.roomTypeId]: {
                                                ...selected,
                                                children: ch || 0,
                                              },
                                            }));
                                          }}
                                          style={{ width: '100%' }}
                                        />
                                      </Col>
                                    </Row>
                                  </>
                                )}
                              </div>
                            ) : (
                              <Alert
                                type="warning"
                                showIcon
                                title="Hạng phòng này hiện đã kín chỗ cho các đêm đã chọn."
                              />
                            )}
                          </Card>
                        </Col>
                      );
                    })}
                  </Row>
                )}
              </Card>
            )}

            {hasSearchedAvail && (
              <Card
                title={
                  <Space>
                    <UserOutlined style={{ color: '#fa8c16' }} />
                    <span>3. Thông tin người đặt & Xác nhận đặt phòng</span>
                  </Space>
                }
                style={{ borderRadius: 8 }}
              >
                <Row gutter={[24, 16]}>
                  <Col xs={24} md={12}>
                    <div style={{ marginBottom: 16 }}>
                      <Text strong style={{ display: 'block', marginBottom: 6 }}>
                        Khách hàng đặt phòng:{' '}
                        <span style={{ color: '#ff4d4f' }}>*</span>
                      </Text>
                      <BookingGuestPicker
                        value={selectedGuestId}
                        onChange={setSelectedGuestId}
                        disabled={isCreatingReservation || bookingUncertain}
                      />
                    </div>

                    <div style={{ marginBottom: 16 }}>
                      <Text strong style={{ display: 'block', marginBottom: 6 }}>
                        Nguồn đặt phòng:
                      </Text>
                      <Select<BookingSource>
                        value={selectedSource}
                        onChange={setSelectedSource}
                        style={{ width: '100%' }}
                        options={BOOKING_SOURCE_OPTIONS}
                      />
                    </div>

                    <div style={{ paddingBottom: 16 }}>
                      <Text strong style={{ display: 'block', marginBottom: 6 }}>
                        Ghi chú đặt phòng (Yêu cầu đặc biệt):
                      </Text>
                      <BookingNotesInput
                        initialValue=""
                        resetKey={bookingNotesResetKey}
                        onChange={(val) => {
                          bookingNotesRef.current = val;
                        }}
                      />
                    </div>
                  </Col>

                  <Col xs={24} md={12}>
                    <div
                      style={{
                        background: '#fafafa',
                        padding: 16,
                        borderRadius: 8,
                        border: '1px solid #f0f0f0',
                      }}
                    >
                      <Title level={5} style={{ marginTop: 0 }}>
                        Tóm tắt chi phí đặt phòng
                      </Title>
                      <Descriptions column={1} size="small" bordered={false}>
                        <Descriptions.Item label="Thời gian nhận/trả">
                          {availDateRange[0].format('DD/MM/YYYY')} -{' '}
                          {availDateRange[1].format('DD/MM/YYYY')} (
                          {totalNightsStay} đêm)
                        </Descriptions.Item>
                        <Descriptions.Item label="Tổng số phòng">
                          <Text strong>{totalSelectedRoomsCount} phòng</Text>
                        </Descriptions.Item>
                      </Descriptions>

                      <Divider style={{ margin: '12px 0' }} />

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          marginBottom: 16,
                        }}
                      >
                        <Text strong style={{ fontSize: 16 }}>
                          TỔNG TIỀN DỰ TOÁN:
                        </Text>
                        <Text
                          strong
                          style={{ fontSize: 22, color: '#389e0d' }}
                        >
                          {formatCurrency(calculatedTotalAmount)}
                        </Text>
                      </div>

                      <BookingDepositFields
                        value={initialDeposit}
                        onChange={setInitialDeposit}
                        maximum={maximumDeposit}
                      />
                      <Button
                        type="primary"
                        size="large"
                        block
                        icon={<CheckCircleOutlined />}
                        disabled={
                          bookingUncertain ||
                          totalSelectedRoomsCount === 0 ||
                          !selectedGuestId
                        }
                        loading={isCreatingReservation}
                        onClick={handleCreateReservation}
                      >
                        {initialDeposit.enabled
                          ? initialDeposit.paymentMethod === 'BANK_TRANSFER' &&
                            initialDeposit.useQr
                            ? 'Tạo đặt phòng & hiển thị QR'
                            : 'Tạo đặt phòng & nhận cọc'
                          : 'Xác nhận Tạo Đặt phòng'}
                      </Button>
                      {totalSelectedRoomsCount === 0 && (
                        <Text
                          type="secondary"
                          style={{
                            display: 'block',
                            textAlign: 'center',
                            marginTop: 8,
                            fontSize: 12,
                          }}
                        >
                          Vui lòng chọn số lượng phòng từ bước 2
                        </Text>
                      )}
                    </div>
                  </Col>
                </Row>
              </Card>
            )}
          </div>
        </ConfigProvider>
      </>
    );
  });
