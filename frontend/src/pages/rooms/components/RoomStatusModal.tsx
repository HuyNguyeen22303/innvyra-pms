import React from 'react';
import { Button, Form, Input, Modal, Select, Typography } from 'antd';
import type { FormInstance } from 'antd';
import { useIdlePreload } from '../../../hooks/useIdlePreload.ts';
import type {
  HousekeepingStatus,
  PhysicalStatus,
  RoomItem,
  RoomTypeItem,
} from '../../../types/rooms.types.ts';
import { RoomFormModal, type RoomFormValues } from './RoomFormModal.tsx';

const { Text } = Typography;

export interface RoomStatusFormValues {
  physicalStatus?: PhysicalStatus;
  housekeepingStatus?: HousekeepingStatus;
  notes?: string;
}

export interface RoomStatusModalProps {
  open: boolean;
  statusTargetRoom: RoomItem | null;
  form: FormInstance<RoomStatusFormValues>;
  submitting: boolean;
  forceRender: boolean;
  onSubmit: (values: RoomStatusFormValues) => void;
  onCancel: () => void;
}

export const RoomStatusModal: React.FC<RoomStatusModalProps> = React.memo(
  ({
    open,
    statusTargetRoom,
    form,
    submitting,
    forceRender,
    onSubmit,
    onCancel,
  }) => (
    <Modal
      title={
        <Text strong style={{ fontSize: 16, color: '#0f172a' }}>
          ⚡ Cập nhật nhanh trạng thái: Phòng {statusTargetRoom?.roomNumber}
        </Text>
      }
      open={open}
      onCancel={onCancel}
      footer={null}
      forceRender={forceRender}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onSubmit}
        style={{ marginTop: 16 }}
      >
        <Form.Item
          name="housekeepingStatus"
          label={<Text strong>Trạng thái dọn phòng</Text>}
        >
          <Select
            options={[
              {
                label: 'Sẵn sàng • Đã dọn xong & sẵn sàng đón khách',
                value: 'READY',
              },
              {
                label: 'Chờ dọn • Phòng cần vệ sinh sau khi khách trả',
                value: 'DIRTY',
              },
              {
                label: 'Đang dọn • Nhân viên buồng phòng đang vệ sinh',
                value: 'CLEANING',
              },
              {
                label: 'Chờ kiểm tra • Đang chờ giám sát nghiệm thu',
                value: 'INSPECTION',
              },
            ]}
          />
        </Form.Item>

        <Form.Item
          name="physicalStatus"
          label={<Text strong>Tình trạng kỹ thuật</Text>}
        >
          <Select
            options={[
              { label: 'Hoạt động bình thường', value: 'ACTIVE' },
              {
                label: 'Bảo trì • Đang khóa để sửa chữa kỹ thuật',
                value: 'MAINTENANCE',
              },
              {
                label: 'Ngừng phục vụ (OOS) • Tạm ngừng mở bán',
                value: 'OUT_OF_SERVICE',
              },
            ]}
          />
        </Form.Item>

        <Form.Item
          name="notes"
          label={<Text strong>Ghi chú bảo trì / buồng phòng</Text>}
        >
          <Input.TextArea rows={2} placeholder="Nội dung cần lưu ý..." />
        </Form.Item>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: 24,
          }}
        >
          <Button onClick={onCancel}>Hủy</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={submitting}
            style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
          >
            Cập nhật ngay
          </Button>
        </div>
      </Form>
    </Modal>
  ),
);

export interface RoomModalsProps {
  open: boolean;
  editingRoom: RoomItem | null;
  roomTypes: RoomTypeItem[];
  screensXs: boolean;
  form: FormInstance<RoomFormValues>;
  submitting: boolean;
  onSubmit: (values: RoomFormValues) => void;
  onCancel: () => void;
  statusOpen: boolean;
  statusTargetRoom: RoomItem | null;
  statusForm: FormInstance<RoomStatusFormValues>;
  statusSubmitting: boolean;
  onQuickStatusSubmit: (values: RoomStatusFormValues) => void;
  onStatusCancel: () => void;
}

/**
 * Owns the deferred (idle) mounting of the two room modals. Keeping the
 * preload flags inside this component means the timer that mounts the hidden
 * forms never re-renders the page body (grid/table/filters).
 */
export const RoomModals: React.FC<RoomModalsProps> = React.memo(
  ({
    open,
    editingRoom,
    roomTypes,
    screensXs,
    form,
    submitting,
    onSubmit,
    onCancel,
    statusOpen,
    statusTargetRoom,
    statusForm,
    statusSubmitting,
    onQuickStatusSubmit,
    onStatusCancel,
  }) => {
    const preloadForm = useIdlePreload(900);
    const preloadStatus = useIdlePreload(1800);

    return (
      <>
        <RoomFormModal
          open={open}
          editingRoom={editingRoom}
          roomTypes={roomTypes}
          screensXs={screensXs}
          form={form}
          submitting={submitting}
          forceRender={preloadForm}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />

        <RoomStatusModal
          open={statusOpen}
          statusTargetRoom={statusTargetRoom}
          form={statusForm}
          submitting={statusSubmitting}
          forceRender={preloadStatus}
          onSubmit={onQuickStatusSubmit}
          onCancel={onStatusCancel}
        />
      </>
    );
  },
);
