import React, { useCallback, useState } from 'react';
import { Badge, Card, Col, Empty, Row, Space, Spin, Typography } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import type { CurrentUser } from '../../../types/auth.types.ts';
import type { HousekeepingTaskItem } from '../../../types/operations.types.ts';
import { CompleteCleaningModal as CompleteTaskModal } from '../CompleteCleaningModal.tsx';
import { useHousekeepingActionMutations } from '../hooks/useHousekeepingMutations.ts';
import { AssignHousekeepingModal } from './AssignHousekeepingModal.tsx';
import { HousekeepingTaskCard } from './HousekeepingTaskCard.tsx';
import { InspectTaskModal } from './InspectTaskModal.tsx';

const { Text } = Typography;

type TaskActionModal = 'assign' | 'complete' | 'inspect' | 'cancel' | null;

export interface HousekeepingKanbanTabProps {
  currentUser: CurrentUser | null;
  isAdminOrManager: boolean;
  directoryGeneration: number;
  selectedDetailId: string | null;
  isLoading: boolean;
  pendingTasks: HousekeepingTaskItem[];
  inProgressTasks: HousekeepingTaskItem[];
  awaitingTasks: HousekeepingTaskItem[];
  completedTasks: HousekeepingTaskItem[];
  getRoomTypeName: (roomTypeId: string) => string;
  onOpenDetail: (taskId: string) => void;
}

export const HousekeepingKanbanTab: React.FC<HousekeepingKanbanTabProps> =
  React.memo(
    ({
      currentUser,
      isAdminOrManager,
      directoryGeneration,
      selectedDetailId,
      isLoading,
      pendingTasks,
      inProgressTasks,
      awaitingTasks,
      completedTasks,
      getRoomTypeName,
      onOpenDetail,
    }) => {
      const [actionTask, setActionTask] = useState<HousekeepingTaskItem | null>(
        null,
      );
      const [activeModal, setActiveModal] = useState<TaskActionModal>(null);

      const closeModal = useCallback(() => {
        setActiveModal(null);
        setActionTask(null);
      }, []);

      const {
        assignMutation,
        startMutation,
        completeMutation,
        inspectMutation,
        cancelMutation,
      } = useHousekeepingActionMutations({
        selectedDetailId,
        onAssignSuccess: closeModal,
        onCompleteSuccess: closeModal,
        onInspectSuccess: closeModal,
        onCancelSuccess: closeModal,
      });

      const {
        mutate: startTask,
        isPending: isAnyStartPending,
        variables: startingTaskId,
      } = startMutation;

      const handleStartTask = useCallback(
        (taskId: string) => {
          if (isAnyStartPending) return;
          startTask(taskId);
        },
        [isAnyStartPending, startTask],
      );

      const handleOpenAssign = useCallback((task: HousekeepingTaskItem) => {
        setActionTask(task);
        setActiveModal('assign');
      }, []);

      const handleOpenComplete = useCallback((task: HousekeepingTaskItem) => {
        setActionTask(task);
        setActiveModal('complete');
      }, []);

      const handleOpenInspect = useCallback((task: HousekeepingTaskItem) => {
        setActionTask(task);
        setActiveModal('inspect');
      }, []);

      const handleOpenCancel = useCallback((task: HousekeepingTaskItem) => {
        setActionTask(task);
        setActiveModal('cancel');
      }, []);

      const columns = [
        {
          key: 'pending',
          title: `1. Chờ xử lý (${pendingTasks.length})`,
          badge: <Badge status="warning" />,
          borderColor: '#faad14',
          emptyText: 'Không có phòng chờ dọn',
          tasks: pendingTasks,
        },
        {
          key: 'inProgress',
          title: `2. Đang dọn dẹp (${inProgressTasks.length})`,
          badge: <Badge status="processing" />,
          borderColor: '#1677ff',
          emptyText: 'Không có phòng đang dọn',
          tasks: inProgressTasks,
        },
        {
          key: 'awaiting',
          title: `3. Chờ kiểm tra (${awaitingTasks.length})`,
          badge: <Badge color="#722ed1" />,
          borderColor: '#722ed1',
          emptyText: 'Không có phòng chờ duyệt',
          tasks: awaitingTasks,
        },
        {
          key: 'completed',
          title: `4. Sẵn sàng (${completedTasks.length})`,
          badge: <Badge status="success" />,
          borderColor: '#52c41a',
          emptyText: 'Chưa có phòng hoàn tất',
          tasks: completedTasks.slice(0, 15),
        },
      ];

      return (
        <div>
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <Spin size="large" />
            </div>
          ) : (
            <Row gutter={[16, 16]}>
              {columns.map((column) => (
                <Col xs={24} md={6} key={column.key}>
                  <Card
                    size="small"
                    title={
                      <Space>
                        {column.badge}
                        <Text strong>{column.title}</Text>
                      </Space>
                    }
                    style={{
                      background: '#fafafa',
                      borderRadius: 8,
                      minHeight: 500,
                      borderTop: `3px solid ${column.borderColor}`,
                    }}
                  >
                    {column.tasks.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={column.emptyText}
                      />
                    ) : (
                      column.tasks.map((task) => (
                        <HousekeepingTaskCard
                          key={task.id}
                          task={task}
                          currentUser={currentUser}
                          isAdminOrManager={isAdminOrManager}
                          roomTypeName={getRoomTypeName(task.room.roomTypeId)}
                          isStartingThisTask={
                            isAnyStartPending && startingTaskId === task.id
                          }
                          isAnyStartPending={isAnyStartPending}
                          onOpenDetail={onOpenDetail}
                          onAssign={handleOpenAssign}
                          onStart={handleStartTask}
                          onComplete={handleOpenComplete}
                          onInspect={handleOpenInspect}
                          onCancel={handleOpenCancel}
                        />
                      ))
                    )}
                  </Card>
                </Col>
              ))}
            </Row>
          )}

          <AssignHousekeepingModal
            open={activeModal === 'assign'}
            task={actionTask}
            directoryGeneration={directoryGeneration}
            confirmLoading={assignMutation.isPending}
            onCancel={closeModal}
            onConfirm={(id, staffId) => assignMutation.mutate({ id, staffId })}
          />

          <CompleteTaskModal
            open={activeModal === 'complete'}
            task={actionTask}
            confirmLoading={completeMutation.isPending}
            onCancel={closeModal}
            onConfirm={(dto) => {
              if (actionTask) {
                completeMutation.mutate({ id: actionTask.id, dto });
              }
            }}
          />

          <InspectTaskModal
            open={activeModal === 'inspect'}
            task={actionTask}
            confirmLoading={inspectMutation.isPending}
            onCancel={closeModal}
            onConfirm={(dto) => {
              if (actionTask) {
                inspectMutation.mutate({ id: actionTask.id, dto });
              }
            }}
          />

          <ReasonConfirmModal
            open={activeModal === 'cancel'}
            title={
              <Space>
                <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />
                <span>
                  Hủy nhiệm vụ buồng phòng — Phòng #
                  {actionTask?.room.roomNumber}
                </span>
              </Space>
            }
            okText="Xác nhận hủy"
            okButtonProps={{ danger: true }}
            confirmLoading={cancelMutation.isPending}
            alert={{
              type: 'warning',
              title: 'Hành động hủy nhiệm vụ',
              description:
                'Khi hủy, nhiệm vụ sẽ kết thúc và phòng vẫn duy trì trạng thái Chờ dọn. Thao tác này giải phóng vị trí nhiệm vụ hoạt động để có thể tạo nhiệm vụ khác sau này.',
            }}
            fieldLabel="Lý do hủy nhiệm vụ:"
            placeholder="VD: Kế hoạch thay đổi, phòng chuyển sang sửa chữa bảo trì, nhân viên phân công nhầm..."
            rows={3}
            requiredMessage="Vui lòng nhập lý do hủy nhiệm vụ!"
            onCancel={closeModal}
            onConfirm={(reason) => {
              if (actionTask) {
                cancelMutation.mutate({ id: actionTask.id, reason });
              }
            }}
          />
        </div>
      );
    },
  );
