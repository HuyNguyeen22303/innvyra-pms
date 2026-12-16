import React, { useState } from 'react';
import { Alert, Modal, Space, Typography } from 'antd';
import { UserSwitchOutlined } from '@ant-design/icons';
import { employeesApi } from '../../../api/employees.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import type { MaintenanceTicketItem } from '../../../types/operations.types.ts';
import { registerStaffMembers } from '../../../utils/staffDirectory.ts';

const { Text } = Typography;

export interface AssignTicketModalProps {
  open: boolean;
  ticket: MaintenanceTicketItem | null;
  directoryGeneration: number;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (ticketId: string, staffId: string) => void;
}

export const AssignTicketModal: React.FC<AssignTicketModalProps> = React.memo(
  ({
    open,
    ticket,
    directoryGeneration,
    confirmLoading,
    onCancel,
    onConfirm,
  }) => {
    const initialTechId = ticket?.assignedTo ? String(ticket.assignedTo) : '';
    const [assignTechId, setAssignTechId] = useState<string>(initialTechId);
    const [prevSyncKey, setPrevSyncKey] = useState<string>(
      open ? `${ticket?.id ?? ''}:${initialTechId}` : '',
    );

    const syncKey = open ? `${ticket?.id ?? ''}:${initialTechId}` : '';
    if (syncKey !== prevSyncKey) {
      setPrevSyncKey(syncKey);
      if (open) {
        setAssignTechId(initialTechId);
      }
    }

    return (
      <Modal
        title={
          <Space>
            <UserSwitchOutlined style={{ color: '#1b4d3e' }} />
            <span>Phân công Kỹ thuật viên — Phiếu #{ticket?.id}</span>
          </Space>
        }
        open={open}
        onCancel={onCancel}
        onOk={() => {
          if (ticket) {
            onConfirm(ticket.id, assignTechId);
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
            title="Chính sách phân công kỹ thuật"
            description="Chỉ nhân viên thuộc vai trò Kỹ thuật, Quản lý hoặc Quản trị viên mới hợp lệ để tiếp nhận sửa chữa."
          />

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Chọn kỹ thuật viên phụ trách:{' '}
              <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            {open && (
              <PaginatedSelect
                value={assignTechId || undefined}
                onChange={(id, staff) => {
                  if (staff) registerStaffMembers([staff], directoryGeneration);
                  setAssignTechId(id ?? '');
                }}
                style={{ width: '100%' }}
                placeholder="Tìm nhân viên..."
                autoPick="first"
                lookupKey={['employees', 'TECHNICIAN', 'active']}
                loadPage={(params, signal) =>
                  employeesApi.list(
                    { ...params, role: 'TECHNICIAN', isActive: true },
                    signal,
                  )
                }
                loadSelected={employeesApi.getById}
                formatOption={(staff) =>
                  `${staff.fullName} (Kỹ thuật viên - ID: ${staff.id})`
                }
              />
            )}
          </div>
        </Space>
      </Modal>
    );
  },
);
