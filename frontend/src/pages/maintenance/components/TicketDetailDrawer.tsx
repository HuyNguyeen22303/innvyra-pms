import React from 'react';
import { Card, Col, Drawer, Row, Space, Spin, Tag, Typography } from 'antd';
import { ToolOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CurrentUser } from '../../../types/auth.types.ts';
import { getStaffDisplay } from '../../../utils/staffDirectory.ts';
import { useMaintenanceTicketDetail } from '../hooks/useMaintenanceTickets.ts';
import { MaintenanceAuditTimeline } from './MaintenanceAuditTimeline.tsx';
import {
  MaintenancePriorityTag,
  MaintenanceTicketStatusTag,
} from './MaintenanceTags.tsx';

const { Text } = Typography;

export interface TicketDetailDrawerProps {
  open: boolean;
  ticketId: string | null;
  currentUser: CurrentUser | null;
  onClose: () => void;
}

export const TicketDetailDrawer: React.FC<TicketDetailDrawerProps> = React.memo(
  ({ open, ticketId, currentUser, onClose }) => {
    const { data: ticketDetailRes, isLoading } = useMaintenanceTicketDetail(
      ticketId,
      open,
    );
    const detail = ticketDetailRes?.data;

    return (
      <Drawer
        title={
          <Space>
            <ToolOutlined style={{ color: '#fa8c16' }} />
            <span>Chi tiết Phiếu sự cố #{ticketId}</span>
          </Space>
        }
        placement="right"
        size={560}
        open={open}
        onClose={onClose}
      >
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <Spin size="large" />
          </div>
        ) : detail ? (
          <div>
            <Card
              size="small"
              style={{
                marginBottom: 20,
                borderRadius: 8,
                background: '#fafafa',
              }}
            >
              <Row gutter={[12, 12]}>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Số phòng:
                  </Text>
                  <div>
                    <Tag
                      color="#1b4d3e"
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        padding: '2px 8px',
                      }}
                    >
                      #{detail.room.roomNumber}
                    </Tag>
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Trạng thái:
                  </Text>
                  <div>
                    <MaintenanceTicketStatusTag status={detail.status} />
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Tiêu đề sự cố:
                  </Text>
                  <div>
                    <Text strong>{detail.title}</Text>
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Mức độ ưu tiên:
                  </Text>
                  <div>
                    <MaintenancePriorityTag priority={detail.priority} />
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Kỹ thuật viên phụ trách:
                  </Text>
                  <div>
                    {detail.assignedTo ? (
                      (() => {
                        const staff = getStaffDisplay(
                          detail.assignedTo,
                          currentUser,
                        );
                        return (
                          <Space size={4}>
                            <Text strong style={{ color: '#1b4d3e' }}>
                              {staff.fullName}
                            </Text>
                            <Tag color={staff.color} style={{ fontSize: 11 }}>
                              {staff.roleTitle}
                            </Tag>
                          </Space>
                        );
                      })()
                    ) : (
                      <Tag color="orange">Chưa phân công</Tag>
                    )}
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Thời gian báo:
                  </Text>
                  <div>
                    {dayjs(detail.reportedAt).format('DD/MM/YYYY HH:mm')}
                  </div>
                </Col>
              </Row>
            </Card>

            <MaintenanceAuditTimeline
              history={detail.history}
              currentUser={currentUser}
              kind="ticket"
            />
          </div>
        ) : null}
      </Drawer>
    );
  },
);
