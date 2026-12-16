import React from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Pagination,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { ApartmentOutlined, LoginOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import type { ReservationSummaryItem } from '../../../types/reservations.types.ts';

const { Text } = Typography;

export interface UnassignedReservationsPanelProps {
  reservations: ReservationSummaryItem[];
  total?: number;
  page: number;
  isError: boolean;
  isPending: boolean;
  onPageChange: (page: number) => void;
  onRetry: () => void;
}

export const UnassignedReservationsPanel: React.FC<
  UnassignedReservationsPanelProps
> = React.memo(
  ({
    reservations,
    total,
    page,
    isError,
    isPending,
    onPageChange,
    onRetry,
  }) => {
    const navigate = useNavigate();

    return (
      <Collapse
        style={{
          borderRadius: 8,
          border: '1px solid #e2e8f0',
          marginBottom: 20,
        }}
        items={[
          {
            key: 'unassigned-reservations',
            label: (
              <Space>
                <ApartmentOutlined style={{ color: '#1b4d3e' }} />
                <Text strong style={{ color: '#1b4d3e' }}>
                  Đơn Đặt Phòng Chưa Gán Phòng Vật Lý
                  {total === undefined ? '' : ` (${total} đơn)`}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  (Khách đã xác nhận đặt nhưng chưa chỉ định số phòng cụ thể
                  trước khi check-in)
                </Text>
              </Space>
            ),
            children: isError ? (
              <Alert
                type="error"
                title="Chưa tải được danh sách đơn"
                action={<Button onClick={onRetry}>Thử lại</Button>}
              />
            ) : isPending ? (
              <Spin />
            ) : reservations.length === 0 ? (
              <Text type="secondary">
                Tất cả các đơn đặt phòng hiện đều đã được gán hoặc đã hoàn tất
                thủ tục.
              </Text>
            ) : (
              <>
                <Row gutter={[12, 12]}>
                  {reservations.map((r) => (
                    <Col xs={24} sm={12} md={8} lg={6} key={r.id}>
                      <Card
                        size="small"
                        style={{
                          borderRadius: 6,
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginBottom: 4,
                          }}
                        >
                          <Text
                            strong
                            style={{ color: '#0f172a', fontSize: 13 }}
                          >
                            {r.bookerGuest?.fullName}
                          </Text>
                          <Tag color="cyan">#{r.confirmationCode}</Tag>
                        </div>
                        <Text
                          type="secondary"
                          style={{
                            fontSize: 11,
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          {r.totalRooms} phòng •{' '}
                          {dayjs(r.checkInDate).format('DD/MM')} ➔{' '}
                          {dayjs(r.checkOutDate).format('DD/MM')} (
                          {r.totalNights} đêm)
                        </Text>
                        <Button
                          size="small"
                          type="primary"
                          icon={<LoginOutlined />}
                          style={{
                            backgroundColor: '#1b4d3e',
                            borderColor: '#1b4d3e',
                            width: '100%',
                            fontSize: 12,
                          }}
                          onClick={() =>
                            navigate(
                              `/stays?tab=arrivals&reservationId=${r.id}`,
                            )
                          }
                        >
                          Gán phòng & Check-in
                        </Button>
                      </Card>
                    </Col>
                  ))}
                </Row>
                {(total ?? 0) > 8 && (
                  <Pagination
                    style={{ marginTop: 12 }}
                    current={page}
                    total={total}
                    pageSize={8}
                    showSizeChanger={false}
                    onChange={onPageChange}
                  />
                )}
              </>
            ),
          },
        ]}
      />
    );
  },
);
