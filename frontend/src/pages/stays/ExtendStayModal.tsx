import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Input,
  Modal,
  Row,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  App as AntdApp,
} from 'antd';
import { CalendarOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { createIdempotencyKey } from '../../api/billing.api.ts';
import { reservationsApi } from '../../api/reservations.api.ts';
import type {
  ExtendReservationDto,
  ExtendReservationResult,
} from '../../types/reservations.types.ts';
import {
  minExtendCheckOutDate,
  prepareAmendmentAttempt,
  type MutationAttempt,
} from '../../utils/reservationAmendments.ts';

const { Text } = Typography;

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const formatCurrency = (amount: string | number): string => {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return Number.isNaN(num) ? '0 ₫' : VND_FORMATTER.format(num);
};

export interface ExtendStayModalProps {
  open: boolean;
  reservationId: string | null;
  hotelDate?: string;
  onCancel: () => void;
  onSuccess?: (result: ExtendReservationResult) => void;
}

export const ExtendStayModal: React.FC<ExtendStayModalProps> = ({
  open,
  reservationId,
  hotelDate,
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

  const syncKey = open && reservation ? `${reservation.id}:${reservation.checkOutDate}` : null;
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(null);
  const [newCheckOutDate, setNewCheckOutDate] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [attempt, setAttempt] = useState<MutationAttempt<ExtendReservationDto> | null>(null);

  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (syncKey && reservation) {
      setNewCheckOutDate(minExtendCheckOutDate(reservation.checkOutDate, hotelDate));
      setReason('');
      setUncertain(false);
      setAttempt(null);
    } else if (!syncKey) {
      setNewCheckOutDate(null);
      setReason('');
      setUncertain(false);
      setAttempt(null);
    }
  }

  const minDateStr = useMemo(
    () => (reservation ? minExtendCheckOutDate(reservation.checkOutDate, hotelDate) : null),
    [reservation, hotelDate],
  );

  const previewQuery = useQuery({
    queryKey: ['extendPreview', reservationId, newCheckOutDate],
    queryFn: ({ signal }) =>
      reservationsApi.extendPreview(reservationId!, newCheckOutDate!, signal),
    enabled: open && Boolean(reservationId && newCheckOutDate),
  });
  const preview = previewQuery.data?.data ?? null;

  const extendMutation = useMutation({
    mutationFn: (currentAttempt: MutationAttempt<ExtendReservationDto>) =>
      reservationsApi.extend(reservationId!, currentAttempt.payload, currentAttempt.key),
    onSuccess: (res) => {
      appMessage.success(
        `Đã gia hạn đơn ${res.data.confirmationCode} đến ${dayjs(res.data.checkOutDate).format('DD/MM/YYYY')} (+${res.data.addedNights} đêm)!`,
        5,
      );
      setAttempt(null);
      setUncertain(false);
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      queryClient.invalidateQueries({ queryKey: ['reservationDetail', reservationId] });
      queryClient.invalidateQueries({ queryKey: ['stays'] });
      queryClient.invalidateQueries({ queryKey: ['stayDetail'] });
      queryClient.invalidateQueries({ queryKey: ['arrivalReservations'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio', reservationId] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-summaries'] });
      queryClient.invalidateQueries({ queryKey: ['billing-folio-items'] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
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
        'Không thể gia hạn lưu trú. Vui lòng kiểm tra lại tình trạng phòng.';
      appMessage.error(msg);
    },
  });

  const handleConfirm = () => {
    if (!reservationId || !newCheckOutDate) return;
    if (uncertain && attempt) {
      extendMutation.mutate(attempt);
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      appMessage.warning('Vui lòng nhập lý do gia hạn lưu trú!');
      return;
    }
    const payload: ExtendReservationDto = {
      newCheckOutDate,
      reason: trimmedReason,
    };
    const nextAttempt = prepareAmendmentAttempt(
      attempt,
      payload,
      false,
      () => createIdempotencyKey('extend'),
    );
    setAttempt(nextAttempt);
    extendMutation.mutate(nextAttempt);
  };

  const isOverstay = Boolean(
    hotelDate && reservation && reservation.checkOutDate.slice(0, 10) <= hotelDate,
  );

  return (
    <Modal
      title={
        <Space>
          <CalendarOutlined style={{ color: '#1677ff' }} />
          <span>Gia hạn lưu trú (Stay Extension)</span>
        </Space>
      }
      open={open}
      onCancel={onCancel}
      width={720}
      destroyOnHidden
      footer={
        <Space>
          <Button onClick={onCancel} disabled={extendMutation.isPending}>
            Đóng
          </Button>
          <Button
            type="primary"
            loading={extendMutation.isPending}
            disabled={
              !reservation ||
              (!uncertain && (!preview?.eligible || !reason.trim() || previewQuery.isFetching))
            }
            onClick={handleConfirm}
          >
            {uncertain ? 'Kiểm tra kết quả / Thử lại' : 'Xác nhận gia hạn & Ghi công nợ'}
          </Button>
        </Space>
      }
    >
      {detailQuery.isLoading || !reservation ? (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <Spin description="Đang tải thông tin đơn lưu trú..." />
        </div>
      ) : (
        <Space orientation="vertical" size="middle" style={{ width: '100%', marginTop: 8 }}>
          {uncertain && (
            <Alert
              type="warning"
              showIcon
              title="Chưa xác định được kết quả gia hạn"
              description="Hệ thống giữ nguyên khóa giao dịch cũ để tránh ghi trùng đêm hoặc công nợ. Bấm 'Kiểm tra kết quả / Thử lại' để xác minh."
            />
          )}

          {isOverstay && (
            <Alert
              type="warning"
              showIcon
              icon={<WarningOutlined />}
              title="Đơn đang quá ngày trả dự kiến (Overstay)"
              description={`Ngày trả phòng hiện tại (${dayjs(reservation.checkOutDate).format('DD/MM/YYYY')}) đã qua hoặc đến hôm nay. Gia hạn sẽ tự động lấp đủ các đêm quá hạn và cộng phí phòng vào Folio.`}
            />
          )}

          {reservation.totalRooms > 1 && (
            <Alert
              type="info"
              showIcon
              title={`Đơn gồm ${reservation.totalRooms} phòng`}
              description="Gia hạn áp dụng đồng bộ cho toàn bộ các phòng đang lưu trú trong đơn này. Nếu chỉ 1 phòng cần ở thêm riêng lẻ, hãy check-out phòng đúng hạn và tạo đơn nối tiếp cho phòng đó."
            />
          )}

          <Card size="small" style={{ borderRadius: 8, background: '#f8fafc' }}>
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered={false}>
              <Descriptions.Item label="Mã đặt phòng">
                <Text strong style={{ color: '#1677ff' }}>
                  {reservation.confirmationCode}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Khách hàng">
                <Text strong>{reservation.bookerGuest?.fullName}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Lịch hiện tại">
                <Text>
                  {dayjs(reservation.checkInDate).format('DD/MM/YYYY')} →{' '}
                  <strong>{dayjs(reservation.checkOutDate).format('DD/MM/YYYY')}</strong> (
                  {reservation.totalNights} đêm)
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Tổng tiền hiện tại">
                <Text strong>{formatCurrency(reservation.totalAmount)}</Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Chọn ngày trả phòng mới: <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            <DatePicker
              style={{ width: '100%' }}
              format="DD/MM/YYYY"
              allowClear={false}
              disabled={uncertain || extendMutation.isPending}
              value={newCheckOutDate ? dayjs(newCheckOutDate) : null}
              disabledDate={(current: Dayjs) =>
                Boolean(minDateStr && current.format('YYYY-MM-DD') < minDateStr)
              }
              onChange={(date) => {
                if (date) {
                  setNewCheckOutDate(date.format('YYYY-MM-DD'));
                  setAttempt(null);
                }
              }}
            />
          </div>

          {previewQuery.isFetching ? (
            <div style={{ textAlign: 'center', padding: '16px 0' }}>
              <Spin size="small" description="Đang kiểm tra tồn phòng & tính giá gia hạn..." />
            </div>
          ) : preview ? (
            <>
              {!preview.eligible ? (
                <Alert
                  type="error"
                  showIcon
                  title="Không thể gia hạn đến ngày đã chọn"
                  description={preview.blockingMessage || 'Vui lòng chọn ngày khác hoặc đổi phòng.'}
                />
              ) : (
                <Alert
                  type="success"
                  showIcon
                  icon={<CheckCircleOutlined />}
                  title={`Có thể gia hạn thêm ${preview.addedNights} đêm`}
                  description={`Các đêm cũ giữ nguyên giá đã chốt; ${preview.addedNights} đêm mới được tính theo giá hạng phòng hiện hành.`}
                />
              )}

              {preview.roomChecks.some((rc) => !rc.eligible) && (
                <Card size="small" title="Kiểm tra phòng vật lý đang ở" style={{ borderRadius: 8 }}>
                  <Space orientation="vertical" size="small" style={{ width: '100%' }}>
                    {preview.roomChecks.map((rc) => (
                      <div key={rc.reservationRoomId}>
                        <Tag color={rc.eligible ? 'green' : 'red'}>
                          Phòng #{rc.roomNumber || '—'} ({rc.roomTypeName})
                        </Tag>
                        <Text type={rc.eligible ? 'secondary' : 'danger'}>
                          {rc.eligible ? 'Khả dụng trong khoảng gia hạn' : rc.message}
                        </Text>
                      </div>
                    ))}
                  </Space>
                </Card>
              )}

              <Row gutter={[12, 12]}>
                <Col xs={12} sm={8}>
                  <Card size="small" style={{ borderRadius: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Tiền phòng thêm
                    </Text>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#1677ff' }}>
                      +{formatCurrency(preview.addedAmount)}
                    </div>
                  </Card>
                </Col>
                <Col xs={12} sm={8}>
                  <Card size="small" style={{ borderRadius: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Tổng đơn sau gia hạn
                    </Text>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#389e0d' }}>
                      {formatCurrency(preview.newTotalAmount)}
                    </div>
                  </Card>
                </Col>
                <Col xs={24} sm={8}>
                  <Card size="small" style={{ borderRadius: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Dư nợ Folio dự kiến
                    </Text>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#d46b08' }}>
                      {formatCurrency(preview.projectedOutstanding)}
                    </div>
                  </Card>
                </Col>
              </Row>

              {preview.nightlyBreakdown.length > 0 && (
                <Table
                  size="small"
                  pagination={false}
                  scroll={{ y: 180 }}
                  rowKey={(row) => `${row.reservationRoomId}:${row.stayDate}`}
                  dataSource={preview.nightlyBreakdown}
                  columns={[
                    {
                      title: 'Phòng',
                      key: 'room',
                      render: (_, r) =>
                        `#${r.roomNumber || '—'} (${r.roomTypeName})`,
                    },
                    {
                      title: 'Đêm thêm',
                      dataIndex: 'stayDate',
                      key: 'stayDate',
                      render: (d: string) => dayjs(d).format('DD/MM/YYYY'),
                    },
                    {
                      title: 'Đơn giá',
                      dataIndex: 'nightlyRate',
                      key: 'nightlyRate',
                      align: 'right',
                      render: (val: string) => formatCurrency(val),
                    },
                  ]}
                />
              )}
            </>
          ) : null}

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Lý do gia hạn: <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            <Input.TextArea
              rows={2}
              disabled={uncertain || extendMutation.isPending}
              placeholder="VD: Khách gia hạn thêm 2 đêm do kéo dài lịch công tác..."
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
