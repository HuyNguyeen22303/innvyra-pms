import React from 'react';
import { Card, Col, Drawer, Row, Space, Spin, Tag, Typography } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CurrentUser } from '../../../types/auth.types.ts';
import { useMaintenanceBlockDetail } from '../hooks/useMaintenanceBlocks.ts';
import { MaintenanceAuditTimeline } from './MaintenanceAuditTimeline.tsx';
import { MaintenanceBlockStatusTag } from './MaintenanceTags.tsx';

const { Text } = Typography;

export interface BlockDetailDrawerProps {
  open: boolean;
  blockId: string | null;
  currentUser: CurrentUser | null;
  onClose: () => void;
}

export const BlockDetailDrawer: React.FC<BlockDetailDrawerProps> = React.memo(
  ({ open, blockId, currentUser, onClose }) => {
    const { data: blockDetailRes, isLoading } = useMaintenanceBlockDetail(
      blockId,
      open,
    );
    const detail = blockDetailRes?.data;

    return (
      <Drawer
        title={
          <Space>
            <LockOutlined style={{ color: '#1b4d3e' }} />
            <span>Chi tiết Lệnh khóa phòng BLK#{blockId}</span>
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
                    <MaintenanceBlockStatusTag status={detail.status} />
                  </div>
                </Col>
                <Col span={24}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Thời gian khóa phòng:
                  </Text>
                  <div>
                    <Text strong>
                      {dayjs(detail.startDate).format('DD/MM/YYYY')} ➔{' '}
                      {dayjs(detail.endDate).format('DD/MM/YYYY')}
                    </Text>
                  </div>
                </Col>
                <Col span={24}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Lý do bảo trì:
                  </Text>
                  <div>
                    <Text>{detail.reason}</Text>
                  </div>
                </Col>
                {detail.releaseNotes && (
                  <Col span={24}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Ghi chú nghiệm thu mở khóa:
                    </Text>
                    <div>
                      <Text strong style={{ color: '#389e0d' }}>
                        {detail.releaseNotes}
                      </Text>
                    </div>
                  </Col>
                )}
              </Row>
            </Card>

            <MaintenanceAuditTimeline
              history={detail.history}
              currentUser={currentUser}
              kind="block"
            />
          </div>
        ) : null}
      </Drawer>
    );
  },
);
