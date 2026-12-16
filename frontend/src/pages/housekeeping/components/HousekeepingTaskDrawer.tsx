import React from 'react';
import {
  Card,
  Col,
  Drawer,
  Empty,
  Row,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { HomeOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CurrentUser } from '../../../types/auth.types.ts';
import {
  formatAuditNote,
  getHousekeepingActionDisplay,
  getStaffDisplay,
} from '../../../utils/staffDirectory.ts';
import { CleaningMaterialHistory } from '../CleaningMaterialHistory.tsx';
import { useHousekeepingTaskDetail } from '../hooks/useHousekeepingQueries.ts';
import {
  HousekeepingPriorityTag,
  HousekeepingStatusTag,
} from './HousekeepingTags.tsx';

const { Text, Title } = Typography;

export interface HousekeepingTaskDrawerProps {
  open: boolean;
  taskId: string | null;
  currentUser: CurrentUser | null;
  getRoomTypeName: (roomTypeId: string) => string;
  onClose: () => void;
}

export const HousekeepingTaskDrawer: React.FC<HousekeepingTaskDrawerProps> =
  React.memo(({ open, taskId, currentUser, getRoomTypeName, onClose }) => {
    const { data: taskDetailRes, isLoading } = useHousekeepingTaskDetail(
      taskId,
      open,
    );
    const detail = taskDetailRes?.data;

    return (
      <Drawer
        title={
          <Space>
            <HomeOutlined style={{ color: '#1b4d3e' }} />
            <span>Chi tiết Nhiệm vụ Buồng phòng #{taskId}</span>
          </Space>
        }
        placement="right"
        size={560}
        open={open}
        onClose={onClose}
      >
        {open && taskId && <CleaningMaterialHistory taskId={taskId} />}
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
                    <HousekeepingStatusTag status={detail.status} />
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Hạng phòng:
                  </Text>
                  <div>
                    <Text strong>
                      {getRoomTypeName(detail.room.roomTypeId)}
                    </Text>
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Mức độ ưu tiên:
                  </Text>
                  <div>
                    <HousekeepingPriorityTag priority={detail.priority} />
                  </div>
                </Col>
                <Col span={12}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Người được phân công:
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
                    Thời điểm tạo:
                  </Text>
                  <div>
                    {dayjs(detail.createdAt).format('DD/MM/YYYY HH:mm')}
                  </div>
                </Col>
              </Row>
            </Card>

            <Title level={5} style={{ marginBottom: 16 }}>
              Lịch sử thao tác vận hành
            </Title>

            {detail.history && detail.history.length > 0 ? (
              <Timeline
                items={detail.history.map((log) => {
                  const actionMeta = getHousekeepingActionDisplay(log.action);
                  const actor = getStaffDisplay(log.actorId, currentUser);
                  const isSuccess =
                    log.action.includes('PASSED') ||
                    log.toStatus === 'COMPLETED';
                  const isFailOrCancel =
                    log.action.includes('FAILED') ||
                    log.action.includes('CANCEL');
                  const timelineColor = isSuccess
                    ? 'green'
                    : isFailOrCancel
                      ? 'red'
                      : 'blue';

                  return {
                    color: timelineColor,
                    children: (
                      <div style={{ marginBottom: 8 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <Tag
                            color={actionMeta.color}
                            style={{ margin: 0, fontWeight: 600 }}
                          >
                            {actionMeta.label}
                          </Tag>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            {dayjs(log.createdAt).format('DD/MM/YYYY HH:mm:ss')}
                          </Text>
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            color: '#595959',
                            marginTop: 6,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <span>Người thực hiện:</span>
                          <Text strong>{actor.fullName}</Text>
                          <Tag
                            color={actor.color}
                            style={{ fontSize: 11, margin: 0 }}
                          >
                            {actor.roleTitle}
                          </Tag>
                        </div>

                        {log.fromStatus && (
                          <div
                            style={{
                              fontSize: 12,
                              color: '#8c8c8c',
                              marginTop: 4,
                            }}
                          >
                            Trạng thái: {log.fromStatus} ➔{' '}
                            <Tag color="blue">{log.toStatus}</Tag>
                          </div>
                        )}

                        {log.notes && (
                          <div
                            style={{
                              marginTop: 6,
                              padding: '6px 10px',
                              background: '#f6ffed',
                              border: '1px solid #b7eb8f',
                              borderRadius: 4,
                              fontSize: 12,
                              color: '#262626',
                            }}
                          >
                            💬 {formatAuditNote(log.notes)}
                          </div>
                        )}
                      </div>
                    ),
                  };
                })}
              />
            ) : (
              <Empty description="Chưa có dữ liệu lịch sử" />
            )}
          </div>
        ) : null}
      </Drawer>
    );
  });
