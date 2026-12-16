import React from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Descriptions,
  Drawer,
  Grid,
  Row,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import {
  CalendarOutlined,
  FileTextOutlined,
  LogoutOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { StaySummaryItem } from '../../../types/stays.types.ts';
import { useStayDetail } from '../hooks/useStaysQueries.ts';
import { STAY_STATUS_CONFIG } from '../stays.constants.ts';

const { Paragraph, Text, Title } = Typography;

export interface StayDetailDrawerProps {
  stayId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onExtend: (reservationId: string) => void;
  onCheckout: (stay: StaySummaryItem) => void;
}

export const StayDetailDrawer: React.FC<StayDetailDrawerProps> = React.memo(
  ({ stayId, canWrite, onClose, onExtend, onCheckout }) => {
    const screens = Grid.useBreakpoint();
    const { detail: stayDetail, isError } = useStayDetail(stayId);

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
              <span>Chi tiết Lượt lưu trú</span>
            </Space>
            {stayDetail && (
              <Badge
                status={
                  STAY_STATUS_CONFIG[stayDetail.status]?.badgeStatus ||
                  'default'
                }
                text={
                  <Text strong>
                    {STAY_STATUS_CONFIG[stayDetail.status]?.text ||
                      stayDetail.status}
                  </Text>
                }
              />
            )}
          </div>
        }
        size={screens.xs ? '100%' : screens.sm ? 560 : 720}
        open={Boolean(stayId)}
        onClose={onClose}
      >
        {isError ? (
          <Alert type="error" showIcon title="Chưa tải được hồ sơ lưu trú" />
        ) : !stayDetail ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <Spin description="Đang tải thông tin lưu trú..." />
          </div>
        ) : (
          <Space orientation="vertical" size="large" style={{ width: '100%' }}>
            {canWrite && stayDetail.status === 'CHECKED_IN' && (
              <Space>
                <Button
                  icon={<CalendarOutlined />}
                  onClick={() => onExtend(stayDetail.reservationId)}
                >
                  Gia hạn lưu trú
                </Button>
                <Button
                  icon={<LogoutOutlined />}
                  onClick={() => onCheckout(stayDetail)}
                >
                  Trả phòng
                </Button>
              </Space>
            )}

            <Card
              size="small"
              style={{
                borderRadius: 8,
                background:
                  stayDetail.status === 'CHECKED_IN' ? '#f6ffed' : '#f9f0ff',
                borderColor:
                  stayDetail.status === 'CHECKED_IN' ? '#b7eb8f' : '#d3adf7',
              }}
            >
              <Row justify="space-between" align="middle">
                <div>
                  <Text type="secondary">Phòng vật lý hiện tại:</Text>
                  <div
                    style={{ fontSize: 24, fontWeight: 700, color: '#1677ff' }}
                  >
                    Phòng #{stayDetail.room.roomNumber}
                  </div>
                  <div style={{ fontSize: 13, color: '#595959' }}>
                    {stayDetail.roomType.name} ({stayDetail.roomType.code})
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <Text type="secondary">Trạng thái vệ sinh:</Text>
                  <div style={{ marginTop: 4 }}>
                    <Tag color="cyan">{stayDetail.room.housekeepingStatus}</Tag>
                  </div>
                </div>
              </Row>
            </Card>

            <Descriptions
              title="1. Thông tin Đơn đặt & Khách hàng"
              bordered
              size="small"
              column={{ xs: 1, sm: 1, md: 2 }}
            >
              <Descriptions.Item label="Khách lưu trú">
                <Text strong>
                  {stayDetail.bookerGuest?.fullName || 'Khách lưu trú'}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Mã xác nhận">
                <Text strong style={{ color: '#1677ff' }}>
                  {stayDetail.confirmationCode}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Ngày đặt đến">
                {dayjs(stayDetail.reservation.checkInDate).format('DD/MM/YYYY')}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày đặt đi">
                {dayjs(stayDetail.reservation.checkOutDate).format(
                  'DD/MM/YYYY',
                )}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions
              title="2. Thời gian thực tế & Nhân viên phụ trách"
              bordered
              size="small"
              column={{ xs: 1, sm: 1, md: 2 }}
            >
              <Descriptions.Item label="Giờ nhận phòng">
                <Text strong>
                  {dayjs(stayDetail.actualCheckinAt).format(
                    'DD/MM/YYYY HH:mm:ss',
                  )}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Nhân viên check-in">
                {stayDetail.checkinStaff?.fullName || 'Hệ thống'}
              </Descriptions.Item>
              <Descriptions.Item label="Giờ trả phòng">
                {stayDetail.actualCheckoutAt ? (
                  <Text strong>
                    {dayjs(stayDetail.actualCheckoutAt).format(
                      'DD/MM/YYYY HH:mm:ss',
                    )}
                  </Text>
                ) : (
                  <Tag color="green">Đang lưu trú</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Nhân viên check-out">
                {stayDetail.checkoutStaff?.fullName || '—'}
              </Descriptions.Item>
            </Descriptions>

            {(stayDetail.checkinNotes || stayDetail.checkoutNotes) && (
              <div>
                <Title level={5} style={{ marginBottom: 8, fontSize: 14 }}>
                  3. Ghi chú nghiệp vụ
                </Title>
                {stayDetail.checkinNotes && (
                  <Card
                    size="small"
                    title="Ghi chú Check-in"
                    style={{ marginBottom: 8, borderRadius: 6 }}
                  >
                    <Paragraph style={{ margin: 0 }}>
                      {stayDetail.checkinNotes}
                    </Paragraph>
                  </Card>
                )}
                {stayDetail.checkoutNotes && (
                  <Card
                    size="small"
                    title="Ghi chú Check-out"
                    style={{ borderRadius: 6 }}
                  >
                    <Paragraph style={{ margin: 0 }}>
                      {stayDetail.checkoutNotes}
                    </Paragraph>
                  </Card>
                )}
              </div>
            )}

            {stayDetail.transfers && stayDetail.transfers.length > 0 && (
              <div>
                <Title level={5} style={{ marginBottom: 12, fontSize: 14 }}>
                  4. Lịch sử đổi phòng ({stayDetail.transfers.length} lần đổi)
                </Title>
                <Timeline
                  items={stayDetail.transfers.map((t) => ({
                    color: 'orange',
                    children: (
                      <div>
                        <div>
                          <strong>
                            Đổi từ phòng #{t.fromRoom.roomNumber} sang phòng #
                            {t.toRoom.roomNumber}
                          </strong>
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: '#8c8c8c',
                            marginTop: 2,
                          }}
                        >
                          Thời gian:{' '}
                          {dayjs(t.transferredAt).format('DD/MM/YYYY HH:mm')} •
                          Thực hiện bởi:{' '}
                          <strong>{t.transferredBy.fullName}</strong>
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: '#262626',
                            marginTop: 4,
                          }}
                        >
                          Lý do: <em>{t.reason}</em>
                        </div>
                      </div>
                    ),
                  }))}
                />
              </div>
            )}
          </Space>
        )}
      </Drawer>
    );
  },
);
