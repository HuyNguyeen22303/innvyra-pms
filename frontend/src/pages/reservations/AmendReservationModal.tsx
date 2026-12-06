import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  App as AntdApp,
} from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { createIdempotencyKey } from '../../api/billing.api.ts';
import { reservationsApi } from '../../api/reservations.api.ts';
import { ResponsiveRangePicker as RangePicker } from '../../components/responsive/ResponsiveRangePicker.tsx';
import type {
  AmendPreviewDto,
  AmendReservationDto,
  AmendReservationResult,
  AmendRoomLineDto,
  BookingSource,
} from '../../types/reservations.types.ts';
import type { RoomTypeItem } from '../../types/rooms.types.ts';
import {
  groupReservationRooms,
  prepareAmendmentAttempt,
  type MutationAttempt,
} from '../../utils/reservationAmendments.ts';

const { Text } = Typography;

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const formatCurrency = (amount: string | number): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return Number.isNaN(num) ? '0 ₫' : VND_FORMATTER.format(num);
};

const SOURCE_OPTIONS: Array<{ label: string; value: BookingSource }> = [
  { label: 'Trực tiếp (DIRECT)', value: 'DIRECT' },
  { label: 'Điện thoại (PHONE)', value: 'PHONE' },
  { label: 'Email (EMAIL)', value: 'EMAIL' },
  { label: 'Khách vãng lai (WALK_IN)', value: 'WALK_IN' },
  { label: 'Đại lý / OTA (AGENT)', value: 'AGENT' },
  { label: 'Khác (OTHER)', value: 'OTHER' },
];

export interface AmendReservationModalProps {
  open: boolean;
  reservationId: string | null;
  hotelDate: string;
  roomTypes: RoomTypeItem[];
  onCancel: () => void;
  onSuccess?: (result: AmendReservationResult) => void;
}

export const AmendReservationModal: React.FC<AmendReservationModalProps> = ({
  open,
  reservationId,
  hotelDate,
  roomTypes,
  onCancel,
  onSuccess,
}) => {
  const { message: appMessage } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['reservationDetail', reservationId],
    queryFn: () => reservationsApi.getById(reservationId!),
    enabled: open && Boolean(reservationId),
  });
  const reservation = detailQuery.data?.data ?? null;

  const syncKey = open && reservation ? `${reservation.id}:${reservation.updatedAt}` : null;
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [rooms, setRooms] = useState<AmendRoomLineDto[]>([]);
  const [bookingSource, setBookingSource] = useState<BookingSource>('DIRECT');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [attempt, setAttempt] = useState<MutationAttempt<AmendReservationDto> | null>(null);

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (syncKey && reservation) {
      setDateRange([dayjs(reservation.checkInDate), dayjs(reservation.checkOutDate)]);
      setRooms(groupReservationRooms(reservation.rooms));
      setBookingSource(reservation.bookingSource);
      setNotes(reservation.notes ?? '');
      setReason('');
      setUncertain(false);
      setAttempt(null);
    } else if (!syncKey) {
      setDateRange(null);
      setRooms([]);
      setReason('');
      setUncertain(false);
      setAttempt(null);
    }
  }

  const roomTypeMap = useMemo(
    () => new Map(roomTypes.map((rt) => [String(rt.id), rt])),
    [roomTypes],
  );

  const previewPayload = useMemo<AmendPreviewDto | null>(() => {
    if (!dateRange || !dateRange[0] || !dateRange[1] || rooms.length === 0) return null;
    if (!dateRange[1].isAfter(dateRange[0], 'day')) return null;
    return {
      checkInDate: dateRange[0].format('YYYY-MM-DD'),
      checkOutDate: dateRange[1].format('YYYY-MM-DD'),
      rooms,
      bookingSource,
      notes: notes.trim() || null,
    };
  }, [dateRange, rooms, bookingSource, notes]);

  const previewQuery = useQuery({
    queryKey: ['amendPreview', reservationId, previewPayload],
    queryFn: ({ signal }) =>
      reservationsApi.amendPreview(reservationId!, previewPayload!, signal),
    enabled: open && Boolean(reservationId && previewPayload),
    placeholderData: keepPreviousData,
  });
  const preview = previewQuery.data?.data ?? null;

  const amendMutation = useMutation({
    mutationFn: (currentAttempt: MutationAttempt<AmendReservationDto>) =>
      reservationsApi.amend(reservationId!, currentAttempt.payload, currentAttempt.key),
    onSuccess: (res) => {
      const qrNotice =
        res.data.cancelledQrCount > 0
          ? ` (đã tự động hủy ${res.data.cancelledQrCount} yêu cầu QR đang chờ)`
          : '';
      appMessage.success(
        `Đã cập nhật đơn ${res.data.confirmationCode}${qrNotice}!`,
        6,
      );
      setAttempt(null);
      setUncertain(false);
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      queryClient.invalidateQueries({ queryKey: ['reservationDetail', reservationId] });
      queryClient.invalidateQueries({ queryKey: ['arrivalReservations'] });
      queryClient.invalidateQueries({ queryKey: ['roomAvailability'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio', reservationId] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-items'] });
      queryClient.invalidateQueries({ queryKey: ['payment-qr'] });
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => /^(report|dashboard)/.test(String(queryKey[0])),
      });
      onSuccess?.(res.data);
      onCancel();
    },
    onError: (err: unknown) => {
      const response = (err as { response?: { status?: number; data?: { error?: { code?: string; message?: string }; message?: string } } })?.response;
      const isUncertain =
        !response ||
        (response.status ?? 0) >= 500 ||
        response.data?.error?.code === 'IDEMPOTENCY_CONFLICT';
      setUncertain(isUncertain);
      if (!isUncertain) setAttempt(null);
      const msg =
        response?.data?.error?.message ||
        response?.data?.message ||
        'Không thể cập nhật đơn đặt phòng. Vui lòng kiểm tra lại.';
      appMessage.error(msg);
    },
  });

  const handleConfirm = () => {
    if (!reservationId || !previewPayload) return;
    if (uncertain && attempt) {
      amendMutation.mutate(attempt);
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      appMessage.warning('Vui lòng nhập lý do chỉnh sửa đơn!');
      return;
    }
    const payload: AmendReservationDto = {
      ...previewPayload,
      reason: trimmedReason,
    };
    const nextAttempt = prepareAmendmentAttempt(
      attempt,
      payload,
      false,
      () => createIdempotencyKey('amend'),
    );
    setAttempt(nextAttempt);
    amendMutation.mutate(nextAttempt);
  };

  const usedTypeIds = new Set(rooms.map((r) => r.roomTypeId));
  const addableRoomTypes = roomTypes.filter(
    (rt) => rt.isActive && !usedTypeIds.has(String(rt.id)),
  );

  const handleAddRoomLine = () => {
    const nextType = addableRoomTypes[0];
    if (!nextType) return;
    setRooms((prev) => [
      ...prev,
      {
        roomTypeId: String(nextType.id),
        quantity: 1,
        adults: Math.min(2, nextType.maxAdults),
        children: 0,
      },
    ]);
    setAttempt(null);
  };

  const updateRoomLine = (index: number, patch: Partial<AmendRoomLineDto>) => {
    setRooms((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;
        const merged = { ...line, ...patch };
        const rt = roomTypeMap.get(merged.roomTypeId);
        if (rt) {
          merged.adults = Math.max(1, Math.min(merged.adults, rt.maxAdults));
          merged.children = Math.max(0, Math.min(merged.children, rt.maxChildren));
        }
        return merged;
      }),
    );
    setAttempt(null);
  };

  const removeRoomLine = (index: number) => {
    if (rooms.length <= 1) return;
    setRooms((prev) => prev.filter((_, i) => i !== index));
    setAttempt(null);
  };

  const deltaNum = preview ? parseFloat(preview.priceDelta) : 0;

  return (
    <Modal
      title={
        <Space>
          <EditOutlined style={{ color: '#1677ff' }} />
          <span>
            Chỉnh sửa đơn đặt phòng {reservation ? `— ${reservation.confirmationCode}` : ''}
          </span>
        </Space>
      }
      open={open}
      onCancel={onCancel}
      width={840}
      destroyOnHidden
      footer={
        <Space>
          <Button onClick={onCancel} disabled={amendMutation.isPending}>
            Đóng
          </Button>
          <Button
            type="primary"
            loading={amendMutation.isPending}
            disabled={
              !reservation ||
              !previewPayload ||
              (!uncertain && (!preview?.eligible || !reason.trim() || previewQuery.isFetching))
            }
            onClick={handleConfirm}
          >
            {uncertain ? 'Kiểm tra kết quả / Thử lại' : 'Xác nhận sửa đơn'}
          </Button>
        </Space>
      }
    >
      {detailQuery.isLoading || !reservation ? (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <Spin description="Đang tải chi tiết đơn đặt phòng..." />
        </div>
      ) : (
        <Space orientation="vertical" size="middle" style={{ width: '100%', marginTop: 8 }}>
          {uncertain && (
            <Alert
              type="warning"
              showIcon
              title="Chưa xác định được kết quả cập nhật"
              description="Hệ thống giữ nguyên khóa giao dịch cũ để tránh trùng bút toán Folio. Bấm 'Kiểm tra kết quả / Thử lại' để xác minh."
            />
          )}

          <Row gutter={[12, 12]}>
            <Col xs={24} md={14}>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Lịch trình nhận - trả phòng: <span style={{ color: '#ff4d4f' }}>*</span>
              </Text>
              <RangePicker
                style={{ width: '100%' }}
                format="DD/MM/YYYY"
                allowClear={false}
                disabled={uncertain || amendMutation.isPending}
                value={dateRange}
                disabledDate={(d) => d.format('YYYY-MM-DD') < hotelDate}
                onChange={(vals) => {
                  if (vals && vals[0] && vals[1]) {
                    setDateRange([vals[0], vals[1]]);
                    setAttempt(null);
                  }
                }}
              />
            </Col>
            <Col xs={24} md={10}>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Kênh đặt phòng:
              </Text>
              <Select
                style={{ width: '100%' }}
                disabled={uncertain || amendMutation.isPending}
                value={bookingSource}
                options={SOURCE_OPTIONS}
                onChange={(val) => {
                  setBookingSource(val);
                  setAttempt(null);
                }}
              />
            </Col>
          </Row>

          {/* Room lines editor */}
          <Card
            size="small"
            title="Hạng phòng & Số lượng phòng"
            style={{ borderRadius: 8 }}
            extra={
              addableRoomTypes.length > 0 && (
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  disabled={uncertain || amendMutation.isPending}
                  onClick={handleAddRoomLine}
                >
                  Thêm hạng phòng
                </Button>
              )
            }
          >
            <Space orientation="vertical" size="small" style={{ width: '100%' }}>
              {rooms.map((line, index) => {
                const rt = roomTypeMap.get(line.roomTypeId);
                const availInfo = preview?.availabilityByType.find(
                  (a) => a.roomTypeId === line.roomTypeId,
                );
                const selectableTypes = roomTypes.filter(
                  (t) =>
                    String(t.id) === line.roomTypeId ||
                    (t.isActive && !usedTypeIds.has(String(t.id))),
                );
                return (
                  <Row
                    key={`${line.roomTypeId}-${index}`}
                    gutter={[8, 8]}
                    align="middle"
                    style={{
                      padding: '8px 10px',
                      background: '#fafafa',
                      borderRadius: 6,
                      border: '1px solid #f0f0f0',
                    }}
                  >
                    <Col xs={24} sm={9}>
                      <Select
                        style={{ width: '100%' }}
                        disabled={uncertain || amendMutation.isPending}
                        value={line.roomTypeId}
                        options={selectableTypes.map((t) => ({
                          value: String(t.id),
                          label: `${t.name} (${formatCurrency(t.basePrice)}/đêm)`,
                        }))}
                        onChange={(val) => updateRoomLine(index, { roomTypeId: val })}
                      />
                    </Col>
                    <Col xs={8} sm={4}>
                      <InputNumber
                        min={1}
                        max={20}
                        style={{ width: '100%' }}
                        disabled={uncertain || amendMutation.isPending}
                        prefix="SL:"
                        value={line.quantity}
                        onChange={(val) => updateRoomLine(index, { quantity: Number(val || 1) })}
                      />
                    </Col>
                    <Col xs={8} sm={4}>
                      <InputNumber
                        min={1}
                        max={rt?.maxAdults ?? 10}
                        style={{ width: '100%' }}
                        disabled={uncertain || amendMutation.isPending}
                        prefix="NL:"
                        value={line.adults}
                        onChange={(val) => updateRoomLine(index, { adults: Number(val || 1) })}
                      />
                    </Col>
                    <Col xs={8} sm={4}>
                      <InputNumber
                        min={0}
                        max={rt?.maxChildren ?? 10}
                        style={{ width: '100%' }}
                        disabled={uncertain || amendMutation.isPending}
                        prefix="TE:"
                        value={line.children}
                        onChange={(val) => updateRoomLine(index, { children: Number(val || 0) })}
                      />
                    </Col>
                    <Col xs={24} sm={3} style={{ textAlign: 'right' }}>
                      <Space size={4}>
                        {availInfo && (
                          <Tag
                            color={
                              availInfo.availableRooms >= line.quantity ? 'green' : 'red'
                            }
                            style={{ margin: 0 }}
                          >
                            Trống {availInfo.availableRooms}
                          </Tag>
                        )}
                        {rooms.length > 1 && (
                          <Button
                            type="text"
                            danger
                            size="small"
                            disabled={uncertain || amendMutation.isPending}
                            icon={<DeleteOutlined />}
                            onClick={() => removeRoomLine(index)}
                          />
                        )}
                      </Space>
                    </Col>
                  </Row>
                );
              })}
            </Space>
          </Card>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú đơn đặt phòng:
            </Text>
            <Input.TextArea
              rows={2}
              disabled={uncertain || amendMutation.isPending}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setAttempt(null);
              }}
              maxLength={5000}
            />
          </div>

          <Divider style={{ margin: '4px 0' }} />

          {/* Preview Diff & Alerts */}
          {previewQuery.isFetching && !preview ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <Spin size="small" description="Đang kiểm tra tồn phòng & đối soát Folio..." />
            </div>
          ) : preview ? (
            <Space orientation="vertical" size="small" style={{ width: '100%' }}>
              {!preview.eligible && (
                <Alert
                  type="error"
                  showIcon
                  title="Chưa thể áp dụng thay đổi"
                  description={preview.blockingMessage || 'Dữ liệu chỉnh sửa không khả dụng.'}
                />
              )}

              {preview.pendingQrWillCancel > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  icon={<WarningOutlined />}
                  title={`Sẽ tự động hủy ${preview.pendingQrWillCancel} yêu cầu chuyển khoản QR đang chờ`}
                  description="Do lịch đặt hoặc tổng tiền thay đổi, các mã QR cũ đang chờ thanh toán sẽ được hủy tự động để tránh thu sai số tiền."
                />
              )}

              {preview.folioImpact.hasFolio && parseFloat(preview.folioImpact.refundDue) > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  title={`Khách đã cọc vượt tổng tiền mới — Cần hoàn trả ${formatCurrency(preview.folioImpact.refundDue)}`}
                  description="Sau khi Quản lý/Admin xác nhận sửa đơn, Folio sẽ ghi nhận bút toán CREDIT âm dư nợ để Thu ngân thực hiện hoàn tiền từ phiếu thu gốc."
                />
              )}

              <Card size="small" style={{ borderRadius: 8, background: '#f8fafc' }}>
                <Row gutter={[12, 12]} align="middle">
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Trước khi sửa
                    </Text>
                    <div style={{ fontWeight: 600 }}>
                      {dayjs(preview.before.checkInDate).format('DD/MM')} →{' '}
                      {dayjs(preview.before.checkOutDate).format('DD/MM')} (
                      {preview.before.totalNights} đêm, {preview.before.totalRooms} phòng)
                    </div>
                    <Text>{formatCurrency(preview.before.totalAmount)}</Text>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Sau khi sửa
                    </Text>
                    <div style={{ fontWeight: 600, color: '#0958d9' }}>
                      {dayjs(preview.after.checkInDate).format('DD/MM')} →{' '}
                      {dayjs(preview.after.checkOutDate).format('DD/MM')} (
                      {preview.after.totalNights} đêm, {preview.after.totalRooms} phòng)
                    </div>
                    <Text strong style={{ color: '#389e0d' }}>
                      {formatCurrency(preview.after.totalAmount)}
                    </Text>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Chênh lệch tổng tiền
                    </Text>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: deltaNum > 0 ? '#1677ff' : deltaNum < 0 ? '#cf1322' : '#595959',
                      }}
                    >
                      {deltaNum > 0 ? '+' : ''}
                      {formatCurrency(preview.priceDelta)}
                    </div>
                    {preview.folioImpact.hasFolio && (
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Dư nợ Folio dự kiến: {formatCurrency(preview.folioImpact.projectedOutstanding)}
                      </Text>
                    )}
                  </Col>
                </Row>
              </Card>
            </Space>
          ) : (
            <Alert
              type="warning"
              showIcon
              title="Vui lòng chọn ngày trả phòng sau ngày nhận phòng ít nhất 1 đêm"
            />
          )}

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Lý do chỉnh sửa đơn: <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            <Input.TextArea
              rows={2}
              disabled={uncertain || amendMutation.isPending}
              placeholder="VD: Khách báo dời ngày nhận phòng sang cuối tuần, giảm từ 2 phòng xuống 1 phòng..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setAttempt(null);
              }}
              maxLength={2000}
              showCount
            />
          </div>
        </Space>
      )}
    </Modal>
  );
};
