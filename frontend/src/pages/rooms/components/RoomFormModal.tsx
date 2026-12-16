import React from 'react';
import { Button, Form, Input, InputNumber, Modal, Select, Typography } from 'antd';
import type { FormInstance } from 'antd';
import type {
  HousekeepingStatus,
  PhysicalStatus,
  RoomItem,
  RoomTypeItem,
} from '../../../types/rooms.types.ts';

const { Text } = Typography;

export interface RoomFormValues {
  roomNumber: string;
  floorNumber: number;
  roomTypeId: string;
  physicalStatus?: PhysicalStatus;
  housekeepingStatus?: HousekeepingStatus;
  notes?: string;
  isActive?: boolean;
}

export interface RoomFormModalProps {
  open: boolean;
  editingRoom: RoomItem | null;
  roomTypes: RoomTypeItem[];
  screensXs: boolean;
  form: FormInstance<RoomFormValues>;
  submitting: boolean;
  forceRender: boolean;
  onSubmit: (values: RoomFormValues) => void;
  onCancel: () => void;
}

export const RoomFormModal: React.FC<RoomFormModalProps> = React.memo(
  ({
    open,
    editingRoom,
    roomTypes,
    screensXs,
    form,
    submitting,
    forceRender,
    onSubmit,
    onCancel,
  }) => (
    <Modal
      title={
        <Text strong style={{ fontSize: 16, color: '#0f172a' }}>
          {editingRoom
            ? `Chỉnh sửa phòng P.${editingRoom.roomNumber}`
            : 'Thêm phòng vật lý mới'}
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
        initialValues={{
          floorNumber: 1,
          physicalStatus: 'ACTIVE',
          housekeepingStatus: 'DIRTY',
          isActive: true,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: screensXs ? '1fr' : '1fr 1fr',
            gap: 16,
          }}
        >
          <Form.Item
            name="roomNumber"
            label={<Text strong>Số phòng (VD: 101, 202)</Text>}
            rules={[{ required: true, message: 'Vui lòng nhập số phòng!' }]}
          >
            <Input placeholder="VD: 101" disabled={!!editingRoom} />
          </Form.Item>

          <Form.Item
            name="floorNumber"
            label={<Text strong>Số tầng</Text>}
            rules={[{ required: true, message: 'Nhập số tầng!' }]}
          >
            <InputNumber min={1} max={10} style={{ width: '100%' }} />
          </Form.Item>
        </div>

        <Form.Item
          name="roomTypeId"
          label={<Text strong>Hạng / Loại phòng</Text>}
          rules={[{ required: true, message: 'Vui lòng chọn loại phòng!' }]}
        >
          <Select
            placeholder="Chọn loại phòng"
            options={roomTypes
              .filter((t) => t.isActive || editingRoom?.roomTypeId === t.id)
              .map((t) => ({
                label: `${t.code} - ${t.name} (${Number(t.basePrice).toLocaleString('vi-VN')} ₫)`,
                value: t.id,
              }))}
          />
        </Form.Item>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: screensXs ? '1fr' : '1fr 1fr',
            gap: 16,
          }}
        >
          <Form.Item
            name="housekeepingStatus"
            label={<Text strong>Trạng thái vệ sinh ban đầu</Text>}
            rules={[{ required: true, message: 'Chọn trạng thái!' }]}
            extra={
              !editingRoom && (
                <div style={{ fontSize: 11, color: '#0284c7', marginTop: 4 }}>
                  ℹ️ <strong>Quy chuẩn:</strong> Phòng mới tạo luôn là{' '}
                  <strong>Chờ dọn</strong> để buồng phòng chuẩn bị trước khi đón
                  khách.
                </div>
              )
            }
          >
            <Select
              disabled={!editingRoom}
              options={[
                { label: 'Chờ dọn (Mặc định ban đầu)', value: 'DIRTY' },
                ...(editingRoom
                  ? [
                      { label: 'Sẵn sàng nhận khách', value: 'READY' },
                      { label: 'Đang dọn', value: 'CLEANING' },
                      { label: 'Chờ kiểm tra', value: 'INSPECTION' },
                    ]
                  : []),
              ]}
            />
          </Form.Item>

          <Form.Item
            name="physicalStatus"
            label={<Text strong>Tình trạng vận hành</Text>}
            rules={[{ required: true, message: 'Chọn tình trạng!' }]}
          >
            <Select
              options={[
                { label: 'Vận hành bình thường', value: 'ACTIVE' },
                { label: 'Ngừng phục vụ (OOS)', value: 'OUT_OF_SERVICE' },
                ...(editingRoom
                  ? [{ label: 'Đang bảo trì', value: 'MAINTENANCE' }]
                  : []),
              ]}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="notes"
          label={<Text strong>Ghi chú sự cố / tiện ích phòng</Text>}
        >
          <Input.TextArea
            rows={2}
            placeholder="VD: Máy lạnh hơi kêu, view sân vườn đẹp..."
          />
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
            {editingRoom ? 'Lưu thay đổi' : 'Tạo mới'}
          </Button>
        </div>
      </Form>
    </Modal>
  ),
);
