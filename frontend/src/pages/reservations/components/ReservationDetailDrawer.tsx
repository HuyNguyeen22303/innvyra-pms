import React from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Grid,
  Row,
  Space,
  Spin,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import {
  CalendarOutlined,
  EditOutlined,
  FileTextOutlined,
  HomeOutlined,
  LoginOutlined,
  RightOutlined,
  StopOutlined,
  UserDeleteOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { ReservationDetailItem } from '../../../types/reservations.types.ts';
import { formatVndCurrency as formatCurrency } from '../../../utils/currency.ts';
import { canMarkNoShow } from '../../../utils/reservationAmendments.ts';
import { usePhysicalRoomNumberLookup } from '../hooks/useReservationLookups.ts';
import { useReservationDetail } from '../hooks/useReservationsList.ts';
import {
  BOOKING_SOURCE_LABELS,
  formatDayOfWeek,
  STATUS_CONFIG,
  type QrBookingRequest,
} from '../reservations.constants.ts';

const { Paragraph, Text, Title } = Typography;

export interface ReservationDetailDrawerProps {
  open: boolean;
  reservationId: string | null;
  hotelDate: string;
  canWrite: boolean;
  isAccountant: boolean;
  onClose: () => void;
  onAmend: (reservationId: string) => void;
  onExtend: (reservationId: string) => void;
  onMarkNoShow: (reservation: ReservationDetailItem) => void;
  onOpenQr: (request: QrBookingRequest) => void;
}

export const ReservationDetailDrawer: React.FC<ReservationDetailDrawerProps> =
  React.memo(
    ({
      open,
      reservationId,
      hotelDate,
      canWrite,
      isAccountant,
      onClose,
      onAmend,
      onExtend,
      onMarkNoShow,
      onOpenQr,
    }) => {
      const screens = Grid.useBreakpoint();
      const navigate = useNavigate();

      const { detail: reservationDetail, isLoading: isLoadingDetail } =
        useReservationDetail(reservationId, open);
      const getPhysicalRoomNumber = usePhysicalRoomNumberLookup(open);

      const canShowExtraActions =
        canWrite &&
        reservationDetail &&
        (reservationDetail.status === 'CONFIRMED' ||
          reservationDetail.status === 'PARTIALLY_CHECKED_IN' ||
          reservationDetail.status === 'CHECKED_IN');

      return (
        <Drawer
          title={
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                paddingRight: 24,
              }}
            >
              <Space>
                <FileTextOutlined style={{ color: '#1677ff' }} />
                <span>Chi tiết Đơn đặt phòng</span>
              </Space>
              {reservationDetail && (
                <Badge
                  status={
                    STATUS_CONFIG[reservationDetail.status]?.badgeStatus ||
                    'default'
                  }
                  text={
                    <Text strong>
                      {STATUS_CONFIG[reservationDetail.status]?.text ||
                        reservationDetail.status}
                    </Text>
                  }
                />
              )}
            </div>
          }
          size={screens.xs ? '100%' : screens.sm ? 560 : 720}
          open={open}
          onClose={onClose}
          extra={
            canShowExtraActions ? (
              <Space wrap>
                {reservationDetail.status === 'CONFIRMED' && (
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => onAmend(reservationDetail.id)}
                  >
                    Chỉnh sửa đơn
                  </Button>
                )}
                {reservationDetail.status === 'CHECKED_IN' && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<CalendarOutlined />}
                    onClick={() => onExtend(reservationDetail.id)}
                  >
                    Gia hạn lưu trú
                  </Button>
                )}
                {reservationDetail.status === 'CONFIRMED' && (
                  <Tooltip
                    title={
                      canMarkNoShow(reservationDetail.checkInDate, hotelDate)
                        ? undefined
                        : 'Chỉ đánh dấu No-show từ ngày nhận phòng trở đi'
                    }
                  >
                    <Button
                      danger
                      size="small"
                      disabled={
                        !canMarkNoShow(reservationDetail.checkInDate, hotelDate)
                      }
                      icon={<UserDeleteOutlined />}
                      onClick={() => onMarkNoShow(reservationDetail)}
                    >
                      No-show
                    </Button>
                  </Tooltip>
                )}
                {(reservationDetail.status === 'CONFIRMED' ||
                  reservationDetail.status === 'PARTIALLY_CHECKED_IN') && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<LoginOutlined />}
                    style={{
                      backgroundColor: '#1b4d3e',
                      borderColor: '#1b4d3e',
                    }}
                    onClick={() => {
                      onClose();
                      navigate(
                        `/stays?tab=arrivals&reservationId=${reservationDetail.id}`,
                      );
                    }}
                  >
                    Làm thủ tục Check-in
                  </Button>
                )}
              </Space>
            ) : null
          }
        >
          {isLoadingDetail || !reservationDetail ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <Spin description="Đang tải thông tin chi tiết đơn..." />
            </div>
          ) : (
            <Space
              orientation="vertical"
              size="large"
              style={{ width: '100%' }}
            >
              <Card
                size="small"
                style={{
                  borderRadius: 8,
                  background: '#f6ffed',
                  borderColor: '#b7eb8f',
                }}
              >
                <Row justify="space-between" align="middle">
                  <div>
                    <Text type="secondary">Mã xác nhận:</Text>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: '#1677ff',
                        letterSpacing: 0.5,
                      }}
                    >
                      {reservationDetail.confirmationCode}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <Text type="secondary">Tổng thanh toán:</Text>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 700,
                        color: '#389e0d',
                      }}
                    >
                      {formatCurrency(reservationDetail.totalAmount)}
                    </div>
                  </div>
                </Row>
              </Card>

              <Descriptions
                title="1. Thông tin Người đặt & Kênh bán"
                bordered
                size="small"
                column={{ xs: 1, sm: 1, md: 2 }}
              >
                <Descriptions.Item label="Khách hàng">
                  <Text strong>{reservationDetail.bookerGuest?.fullName}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Kênh đặt phòng">
                  <Tag
                    color={
                      BOOKING_SOURCE_LABELS[reservationDetail.bookingSource]
                        ?.color || 'default'
                    }
                  >
                    {BOOKING_SOURCE_LABELS[reservationDetail.bookingSource]
                      ?.text || reservationDetail.bookingSource}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Người tạo đơn">
                  {reservationDetail.createdBy?.fullName || 'Hệ thống'}
                </Descriptions.Item>
                <Descriptions.Item label="Thời gian tạo">
                  {dayjs(reservationDetail.createdAt).format(
                    'DD/MM/YYYY HH:mm:ss',
                  )}
                </Descriptions.Item>
              </Descriptions>

              <div>
                <Title level={5} style={{ marginBottom: 8, fontSize: 14 }}>
                  2. Lịch trình lưu trú
                </Title>
                <Card
                  size="small"
                  style={{
                    borderRadius: 10,
                    background:
                      'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <Row
                    gutter={[16, 16]}
                    align="middle"
                    justify="space-between"
                  >
                    <Col xs={24} sm={10}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 10,
                            backgroundColor: '#e6f4ff',
                            color: '#0958d9',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            boxShadow: '0 2px 4px rgba(0,0,0,0.03)',
                          }}
                        >
                          <CalendarOutlined />
                        </div>
                        <div>
                          <Text
                            type="secondary"
                            style={{ fontSize: 12, display: 'block' }}
                          >
                            Nhận phòng (Check-in):
                          </Text>
                          <Text
                            strong
                            style={{
                              fontSize: 16,
                              color: '#0958d9',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {dayjs(reservationDetail.checkInDate).format(
                              'DD/MM/YYYY',
                            )}
                          </Text>
                          <div
                            style={{
                              fontSize: 12,
                              color: '#64748b',
                              marginTop: 2,
                            }}
                          >
                            {formatDayOfWeek(reservationDetail.checkInDate)} •
                            Sau 14:00
                          </div>
                        </div>
                      </div>
                    </Col>

                    <Col xs={24} sm={4} style={{ textAlign: 'center' }}>
                      <div
                        style={{
                          display: 'inline-flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Tag
                          color="blue"
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            padding: '2px 10px',
                            borderRadius: 12,
                            margin: 0,
                          }}
                        >
                          {reservationDetail.totalNights} đêm
                        </Tag>
                        <RightOutlined
                          style={{ color: '#94a3b8', fontSize: 12 }}
                        />
                        <Text
                          type="secondary"
                          style={{ fontSize: 11, whiteSpace: 'nowrap' }}
                        >
                          {reservationDetail.totalRooms} phòng
                        </Text>
                      </div>
                    </Col>

                    <Col xs={24} sm={10}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 10,
                            backgroundColor: '#f6ffed',
                            color: '#389e0d',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                            boxShadow: '0 2px 4px rgba(0,0,0,0.03)',
                          }}
                        >
                          <CalendarOutlined />
                        </div>
                        <div>
                          <Text
                            type="secondary"
                            style={{ fontSize: 12, display: 'block' }}
                          >
                            Trả phòng (Check-out):
                          </Text>
                          <Text
                            strong
                            style={{
                              fontSize: 16,
                              color: '#389e0d',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {dayjs(reservationDetail.checkOutDate).format(
                              'DD/MM/YYYY',
                            )}
                          </Text>
                          <div
                            style={{
                              fontSize: 12,
                              color: '#64748b',
                              marginTop: 2,
                            }}
                          >
                            {formatDayOfWeek(reservationDetail.checkOutDate)} •
                            Trước 12:00
                          </div>
                        </div>
                      </div>
                    </Col>
                  </Row>
                </Card>
              </div>

              <div>
                <Title level={5} style={{ marginBottom: 12 }}>
                  3. Danh sách phòng & Bảng giá từng đêm (
                  {reservationDetail.rooms?.length || 0} phòng)
                </Title>
                {reservationDetail.rooms?.map((room, index) => (
                  <Card
                    key={room.id}
                    size="small"
                    style={{ marginBottom: 12, borderRadius: 8 }}
                    title={
                      <Space>
                        <HomeOutlined style={{ color: '#1677ff' }} />
                        <span>
                          Phòng {index + 1}: {room.roomType?.name} (
                          {room.roomType?.code})
                        </span>
                      </Space>
                    }
                    extra={
                      <Space>
                        <Tag color="blue">{room.adults} Người lớn</Tag>
                        {room.children > 0 && (
                          <Tag color="green">{room.children} Trẻ em</Tag>
                        )}
                        {room.roomId ? (
                          <Tag color="purple">
                            Phòng #{getPhysicalRoomNumber(room.roomId)}
                          </Tag>
                        ) : (
                          <Tag color="default">Chưa gán phòng vật lý</Tag>
                        )}
                      </Space>
                    }
                  >
                    <Table
                      size="small"
                      pagination={false}
                      dataSource={room.nights}
                      rowKey="stayDate"
                      columns={[
                        {
                          title: 'Ngày lưu trú',
                          dataIndex: 'stayDate',
                          key: 'stayDate',
                          render: (date: string) =>
                            `${dayjs(date).format('DD/MM/YYYY')} (${formatDayOfWeek(date)})`,
                        },
                        {
                          title: 'Giá phòng / đêm (VND)',
                          dataIndex: 'nightlyRate',
                          key: 'nightlyRate',
                          align: 'right',
                          render: (rate: string) => (
                            <Text strong style={{ color: '#389e0d' }}>
                              {formatCurrency(rate)}
                            </Text>
                          ),
                        },
                      ]}
                    />
                  </Card>
                ))}
              </div>

              {(canWrite || isAccountant) && (
                <Button
                  onClick={() => {
                    const allowDeposit = [
                      'CONFIRMED',
                      'PARTIALLY_CHECKED_IN',
                      'CHECKED_IN',
                    ].includes(reservationDetail.status);
                    onOpenQr({
                      id: reservationDetail.id,
                      allowDeposit,
                      initialType: allowDeposit ? 'DEPOSIT' : 'PAYMENT',
                    });
                  }}
                >
                  Nhận chuyển khoản QR / Lịch sử QR
                </Button>
              )}

              {reservationDetail.notes && (
                <Card
                  size="small"
                  title="4. Ghi chú yêu cầu đặc biệt"
                  style={{ borderRadius: 8 }}
                >
                  <Paragraph style={{ margin: 0, whiteSpace: 'pre-line' }}>
                    {reservationDetail.notes}
                  </Paragraph>
                </Card>
              )}

              {reservationDetail.cancellation && (
                <Alert
                  type={
                    reservationDetail.status === 'NO_SHOW' ? 'warning' : 'error'
                  }
                  showIcon
                  icon={
                    reservationDetail.status === 'NO_SHOW' ? (
                      <UserDeleteOutlined />
                    ) : (
                      <StopOutlined />
                    )
                  }
                  title={
                    reservationDetail.status === 'NO_SHOW'
                      ? `Khách không đến (No-show) — ghi nhận lúc ${dayjs(
                          reservationDetail.cancellation.cancelledAt,
                        ).format('DD/MM/YYYY HH:mm:ss')}`
                      : `Đơn đặt phòng đã bị hủy vào ${dayjs(
                          reservationDetail.cancellation.cancelledAt,
                        ).format('DD/MM/YYYY HH:mm:ss')}`
                  }
                  description={
                    <div>
                      {reservationDetail.cancellation.cancelledBy && (
                        <div>
                          {reservationDetail.status === 'NO_SHOW'
                            ? 'Nhân viên ghi nhận: '
                            : 'Người thực hiện hủy: '}
                          <strong>
                            {reservationDetail.cancellation.cancelledBy.fullName}
                          </strong>
                        </div>
                      )}
                      {reservationDetail.cancellation.reason && (
                        <div style={{ marginTop: 4 }}>
                          {reservationDetail.status === 'NO_SHOW'
                            ? 'Lý do khách không đến: '
                            : 'Lý do hủy: '}
                          <em>{reservationDetail.cancellation.reason}</em>
                        </div>
                      )}
                    </div>
                  }
                />
              )}

              {reservationDetail.auditLogs &&
                reservationDetail.auditLogs.length > 0 && (
                  <div>
                    <Title
                      level={5}
                      style={{ marginBottom: 12, fontSize: 14 }}
                    >
                      5. Lịch sử chỉnh sửa & gia hạn (
                      {reservationDetail.auditLogs.length})
                    </Title>
                    <Timeline
                      items={reservationDetail.auditLogs.map((entry) => {
                        const ch = entry.changes as Record<
                          string,
                          string | number | undefined
                        >;
                        return {
                          color:
                            entry.action === 'EXTENDED' ? 'green' : 'blue',
                          children: (
                            <div>
                              <div>
                                <Tag
                                  color={
                                    entry.action === 'EXTENDED'
                                      ? 'green'
                                      : 'blue'
                                  }
                                >
                                  {entry.action === 'EXTENDED'
                                    ? 'Gia hạn lưu trú'
                                    : 'Chỉnh sửa đơn'}
                                </Tag>
                                <strong>{entry.actor.fullName}</strong>
                                <Text
                                  type="secondary"
                                  style={{ fontSize: 12, marginLeft: 8 }}
                                >
                                  {dayjs(entry.createdAt).format(
                                    'DD/MM/YYYY HH:mm:ss',
                                  )}
                                </Text>
                              </div>
                              {entry.action === 'EXTENDED' &&
                                ch.oldCheckOutDate &&
                                ch.newCheckOutDate && (
                                  <div style={{ fontSize: 12, marginTop: 4 }}>
                                    Trả phòng:{' '}
                                    {dayjs(String(ch.oldCheckOutDate)).format(
                                      'DD/MM/YYYY',
                                    )}{' '}
                                    →{' '}
                                    <strong>
                                      {dayjs(String(ch.newCheckOutDate)).format(
                                        'DD/MM/YYYY',
                                      )}
                                    </strong>{' '}
                                    (+{ch.addedNights ?? 0} đêm, +
                                    {formatCurrency(ch.addedAmount ?? 0)})
                                  </div>
                                )}
                              {entry.action === 'AMENDED' &&
                                ch.oldCheckInDate &&
                                ch.newCheckInDate && (
                                  <div style={{ fontSize: 12, marginTop: 4 }}>
                                    {dayjs(String(ch.oldCheckInDate)).format(
                                      'DD/MM',
                                    )}
                                    –
                                    {dayjs(String(ch.oldCheckOutDate)).format(
                                      'DD/MM',
                                    )}{' '}
                                    →{' '}
                                    <strong>
                                      {dayjs(String(ch.newCheckInDate)).format(
                                        'DD/MM',
                                      )}
                                      –
                                      {dayjs(String(ch.newCheckOutDate)).format(
                                        'DD/MM',
                                      )}
                                    </strong>{' '}
                                    ({ch.oldTotalRooms} → {ch.newTotalRooms}{' '}
                                    phòng •{' '}
                                    {formatCurrency(ch.oldTotalAmount ?? 0)} →{' '}
                                    {formatCurrency(ch.newTotalAmount ?? 0)})
                                  </div>
                                )}
                              {entry.reason && (
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: '#595959',
                                    marginTop: 2,
                                  }}
                                >
                                  Lý do: <em>{entry.reason}</em>
                                </div>
                              )}
                            </div>
                          ),
                        };
                      })}
                    />
                  </div>
                )}
            </Space>
          )}
        </Drawer>
      );
    },
  );
