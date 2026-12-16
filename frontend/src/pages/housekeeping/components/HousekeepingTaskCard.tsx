import React from 'react';
import { Button, Card, Space, Tag, Tooltip, Typography } from 'antd';
import {
  CheckCircleOutlined,
  CheckOutlined,
  CloseOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type { HousekeepingTaskItem } from '../../../types/operations.types.ts';
import { getStaffDisplay } from '../../../utils/staffDirectory.ts';
import { HousekeepingPriorityTag } from './HousekeepingTags.tsx';

const { Paragraph, Text } = Typography;

export interface HousekeepingTaskCardProps {
  task: HousekeepingTaskItem;
  currentUser: CurrentUser | null;
  isAdminOrManager: boolean;
  roomTypeName: string;
  isStartingThisTask: boolean;
  isAnyStartPending: boolean;
  onOpenDetail: (taskId: string) => void;
  onAssign: (task: HousekeepingTaskItem) => void;
  onStart: (taskId: string) => void;
  onComplete: (task: HousekeepingTaskItem) => void;
  onInspect: (task: HousekeepingTaskItem) => void;
  onCancel: (task: HousekeepingTaskItem) => void;
}

export const HousekeepingTaskCard: React.FC<HousekeepingTaskCardProps> =
  React.memo(
    ({
      task,
      currentUser,
      isAdminOrManager,
      roomTypeName,
      isStartingThisTask,
      isAnyStartPending,
      onOpenDetail,
      onAssign,
      onStart,
      onComplete,
      onInspect,
      onCancel,
    }) => {
      const isAssignedToMe =
        String(task.assignedTo) === String(currentUser?.id);
      const canStartOrComplete = isAssignedToMe;

      return (
        <Card
          size="small"
          style={{
            marginBottom: 12,
            borderRadius: 8,
            boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
            border: '1px solid #e8e8e8',
            borderLeft:
              task.priority === 'URGENT'
                ? '4px solid #ff4d4f'
                : task.priority === 'HIGH'
                  ? '4px solid #fa8c16'
                  : '4px solid #1677ff',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <Space>
              <Tag
                color="#1b4d3e"
                style={{ fontSize: 14, fontWeight: 700, padding: '2px 8px' }}
              >
                #{task.room.roomNumber}
              </Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Tầng {task.room.floorNumber}
              </Text>
            </Space>
            <HousekeepingPriorityTag priority={task.priority} />
          </div>

          <div style={{ marginBottom: 8 }}>
            <Text strong style={{ fontSize: 13, color: '#262626' }}>
              {roomTypeName}
            </Text>
          </div>

          <div style={{ marginBottom: 8 }}>
            <Space size={6} wrap>
              <UserOutlined
                style={{ color: task.assignedTo ? '#1b4d3e' : '#8c8c8c' }}
              />
              {task.assignedTo ? (
                (() => {
                  const staff = getStaffDisplay(task.assignedTo, currentUser);
                  return (
                    <Space size={4}>
                      <Text strong style={{ fontSize: 12, color: '#1b4d3e' }}>
                        {staff.fullName}
                      </Text>
                      <Tag
                        color={staff.color}
                        style={{
                          fontSize: 10,
                          margin: 0,
                          padding: '0 4px',
                          lineHeight: '18px',
                        }}
                      >
                        {staff.roleTitle}
                      </Tag>
                    </Space>
                  );
                })()
              ) : (
                <Tag color="orange" style={{ fontSize: 11 }}>
                  Chưa phân công
                </Tag>
              )}
            </Space>
          </div>

          {task.notes && (
            <Paragraph
              ellipsis={{ rows: 2 }}
              type="secondary"
              style={{
                fontSize: 12,
                marginBottom: 8,
                background: '#fafafa',
                padding: 6,
                borderRadius: 4,
              }}
            >
              💬 {task.notes}
            </Paragraph>
          )}

          <div style={{ fontSize: 11, color: '#8c8c8c', marginBottom: 12 }}>
            <div>Tạo: {dayjs(task.createdAt).format('DD/MM/YYYY HH:mm')}</div>
            {task.startedAt && (
              <div>
                Bắt đầu: {dayjs(task.startedAt).format('DD/MM/YYYY HH:mm')}
              </div>
            )}
            {task.completedAt && (
              <div>
                Xong: {dayjs(task.completedAt).format('DD/MM/YYYY HH:mm')}
              </div>
            )}
          </div>

          <div
            style={{
              borderTop: '1px solid #f0f0f0',
              paddingTop: 8,
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            <Button
              size="small"
              type="text"
              icon={<EyeOutlined />}
              onClick={() => onOpenDetail(task.id)}
            >
              Lịch sử
            </Button>

            {task.status === 'PENDING' && (
              <Space size={4}>
                {isAdminOrManager && (
                  <Tooltip title="Phân công nhân viên dọn phòng">
                    <Button
                      size="small"
                      icon={<UserSwitchOutlined />}
                      onClick={() => onAssign(task)}
                    >
                      Phân công
                    </Button>
                  </Tooltip>
                )}

                {canStartOrComplete && (
                  <Tooltip title="Bắt đầu dọn phòng">
                    <Button
                      size="small"
                      type="primary"
                      icon={<PlayCircleOutlined />}
                      style={{
                        background: '#1b4d3e',
                        borderColor: '#1b4d3e',
                      }}
                      loading={isStartingThisTask}
                      disabled={isAnyStartPending}
                      onClick={() => onStart(task.id)}
                    >
                      Bắt đầu
                    </Button>
                  </Tooltip>
                )}

                {isAdminOrManager && (
                  <Tooltip title="Hủy nhiệm vụ dọn phòng">
                    <Button
                      size="small"
                      danger
                      icon={<CloseOutlined />}
                      onClick={() => onCancel(task)}
                    />
                  </Tooltip>
                )}
              </Space>
            )}

            {task.status === 'IN_PROGRESS' && (
              <Space size={4}>
                {canStartOrComplete && (
                  <Tooltip title="Báo cáo hoàn thành & gửi yêu cầu nghiệm thu">
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckOutlined />}
                      style={{
                        background: '#722ed1',
                        borderColor: '#722ed1',
                      }}
                      onClick={() => onComplete(task)}
                    >
                      Báo dọn xong
                    </Button>
                  </Tooltip>
                )}

                {isAdminOrManager && (
                  <Tooltip title="Hủy nhiệm vụ dọn phòng">
                    <Button
                      size="small"
                      danger
                      icon={<CloseOutlined />}
                      onClick={() => onCancel(task)}
                    />
                  </Tooltip>
                )}
              </Space>
            )}

            {task.status === 'AWAITING_INSPECTION' && (
              <Space size={4}>
                {isAdminOrManager ? (
                  <Button
                    size="small"
                    type="primary"
                    style={{
                      background: '#52c41a',
                      borderColor: '#52c41a',
                    }}
                    icon={<CheckCircleOutlined />}
                    onClick={() => onInspect(task)}
                  >
                    Nghiệm thu
                  </Button>
                ) : (
                  <Tag color="purple">Chờ quản lý duyệt</Tag>
                )}
              </Space>
            )}

            {task.status === 'COMPLETED' && (
              <Tag color="success" icon={<CheckCircleOutlined />}>
                Sẵn sàng
              </Tag>
            )}
          </div>
        </Card>
      );
    },
  );
