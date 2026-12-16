import React, { useState } from 'react';
import { Alert, Modal, Space, Typography } from 'antd';
import { UserSwitchOutlined } from '@ant-design/icons';
import { employeesApi } from '../../../api/employees.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import type { HousekeepingTaskItem } from '../../../types/operations.types.ts';
import { registerStaffMembers } from '../../../utils/staffDirectory.ts';

const { Text } = Typography;

export interface AssignHousekeepingModalProps {
  open: boolean;
  task: HousekeepingTaskItem | null;
  directoryGeneration: number;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (taskId: string, staffId: string) => void;
}

export const AssignHousekeepingModal: React.FC<AssignHousekeepingModalProps> =
  React.memo(
    ({
      open,
      task,
      directoryGeneration,
      confirmLoading,
      onCancel,
      onConfirm,
    }) => {
      const initialStaffId = task?.assignedTo ? String(task.assignedTo) : '';
      const [assignStaffId, setAssignStaffId] =
        useState<string>(initialStaffId);
      const [prevSyncKey, setPrevSyncKey] = useState<string>(
        open ? `${task?.id ?? ''}:${initialStaffId}` : '',
      );

      const syncKey = open ? `${task?.id ?? ''}:${initialStaffId}` : '';
      if (syncKey !== prevSyncKey) {
        setPrevSyncKey(syncKey);
        if (open) {
          setAssignStaffId(initialStaffId);
        }
      }

      return (
        <Modal
          title={
            <Space>
              <UserSwitchOutlined style={{ color: '#1b4d3e' }} />
              <span>
                Phân công nhân viên buồng phòng — Phòng #{task?.room.roomNumber}
              </span>
            </Space>
          }
          open={open}
          onCancel={onCancel}
          onOk={() => {
            if (task) {
              onConfirm(task.id, assignStaffId);
            }
          }}
          okText="Xác nhận phân công"
          cancelText="Đóng"
          confirmLoading={confirmLoading}
        >
          <Space
            orientation="vertical"
            size={16}
            style={{ width: '100%', marginTop: 8 }}
          >
            <Alert
              type="info"
              showIcon
              title="Chính sách phân công"
              description="Chỉ nhân viên thuộc vai trò Buồng phòng, Quản lý hoặc Quản trị viên mới hợp lệ để nhận nhiệm vụ."
            />

            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Chọn nhân viên phụ trách:{' '}
                <span style={{ color: '#ff4d4f' }}>*</span>
              </Text>
              {open && (
                <PaginatedSelect
                  value={assignStaffId || undefined}
                  onChange={(id, staff) => {
                    if (staff) {
                      registerStaffMembers([staff], directoryGeneration);
                    }
                    setAssignStaffId(id ?? '');
                  }}
                  style={{ width: '100%' }}
                  placeholder="Tìm nhân viên..."
                  autoPick="first"
                  lookupKey={['employees', 'HOUSEKEEPING', 'active']}
                  loadPage={(params, signal) =>
                    employeesApi.list(
                      { ...params, role: 'HOUSEKEEPING', isActive: true },
                      signal,
                    )
                  }
                  loadSelected={employeesApi.getById}
                  formatOption={(staff) =>
                    `${staff.fullName} (Buồng phòng - ID: ${staff.id})`
                  }
                />
              )}
            </div>
          </Space>
        </Modal>
      );
    },
  );
