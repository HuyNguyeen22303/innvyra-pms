import React from 'react';
import { Alert, Form, Input, Modal, Select, Space } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { ResponsiveRangePicker as RangePicker } from '../../../components/responsive/ResponsiveRangePicker.tsx';
import type { CreateMaintenanceBlockDto } from '../../../types/operations.types.ts';
import {
  useLinkableTickets,
  type RoomSelectOption,
} from '../hooks/useMaintenanceLookups.ts';

interface CreateBlockFormValues {
  roomId: string;
  dateRange: [Dayjs, Dayjs];
  maintenanceTicketId?: string;
  reason: string;
}

export interface CreateBlockModalProps {
  open: boolean;
  hotelDate?: string;
  roomOptions: RoomSelectOption[];
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (dto: CreateMaintenanceBlockDto) => void;
}

export const CreateBlockModal: React.FC<CreateBlockModalProps> = React.memo(
  ({ open, hotelDate, roomOptions, confirmLoading, onCancel, onSubmit }) => {
    const [form] = Form.useForm<CreateBlockFormValues>();
    const linkableTickets = useLinkableTickets(open);

    const handleCancel = () => {
      form.resetFields();
      onCancel();
    };

    const handleFinish = (values: CreateBlockFormValues) => {
      const [start, end] = values.dateRange;
      onSubmit({
        roomId: values.roomId,
        startDate: start.format('YYYY-MM-DD'),
        endDate: end.format('YYYY-MM-DD'),
        reason: values.reason.trim(),
        maintenanceTicketId: values.maintenanceTicketId || undefined,
      });
    };

    return (
      <Modal
        title={
          <Space>
            <LockOutlined style={{ color: '#1b4d3e' }} />
            <span>Tạo lệnh Khóa phòng Bảo trì</span>
          </Space>
        }
        open={open}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Tạo lệnh khóa"
        cancelText="Hủy"
        confirmLoading={confirmLoading}
        afterClose={() => form.resetFields()}
      >
        <Alert
          type="warning"
          showIcon
          title="Chính sách khóa phòng kỹ thuật"
          description="Khoảng ngày khóa sẽ loại trừ số lượng phòng này khỏi quỹ phòng trống mở bán. Phòng không được có khách đang lưu trú."
          style={{ marginBottom: 16 }}
        />

        <Form<CreateBlockFormValues>
          form={form}
          layout="vertical"
          onFinish={handleFinish}
        >
          <Form.Item
            name="roomId"
            label="Chọn phòng cần khóa bảo trì"
            rules={[{ required: true, message: 'Vui lòng chọn số phòng' }]}
          >
            <Select
              placeholder="Chọn số phòng..."
              showSearch
              filterOption={(input, option) =>
                String(option?.label ?? '')
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
              options={roomOptions}
            />
          </Form.Item>

          <Form.Item
            name="dateRange"
            label="Khoảng thời gian khóa phòng [Ngày bắt đầu - Ngày kết thúc)"
            extra="Quy tắc tính đêm phòng: Tối thiểu là 1 đêm (Ví dụ: Từ 15/10/2026 đến 16/10/2026)."
            rules={[
              { required: true, message: 'Vui lòng chọn khoảng ngày bảo trì' },
              {
                validator: async (_, value: [Dayjs, Dayjs] | null | undefined) => {
                  if (value && value[0] && value[1] && value[0].isSame(value[1], 'day')) {
                    return Promise.reject(
                      new Error(
                        'Khoảng thời gian khóa tối thiểu là 1 đêm (Ngày kết thúc phải sau Ngày bắt đầu ít nhất 1 ngày)!',
                      ),
                    );
                  }
                },
              },
            ]}
          >
            <RangePicker
              style={{ width: '100%' }}
              format="DD/MM/YYYY"
              disabledDate={(current) =>
                !hotelDate || current.format('YYYY-MM-DD') < hotelDate
              }
            />
          </Form.Item>

          <Form.Item
            name="maintenanceTicketId"
            label="Liên kết Phiếu sự cố kỹ thuật (tùy chọn)"
          >
            <Select
              placeholder="Chọn phiếu sự cố liên quan..."
              allowClear
              options={linkableTickets.map((t) => ({
                value: String(t.id),
                label: `Phiếu #${t.id} - Phòng #${t.room.roomNumber}: ${t.title}`,
              }))}
            />
          </Form.Item>

          <div style={{ paddingBottom: 16 }}>
            <Form.Item
              name="reason"
              label="Lý do khóa phòng bảo trì"
              rules={[
                { required: true, message: 'Vui lòng nhập lý do khóa bảo trì' },
              ]}
            >
              <Input.TextArea
                rows={3}
                placeholder="VD: Sơn sửa lại tường phòng, thay thế sàn gỗ mục, nâng cấp hệ thống điều hòa trung tâm..."
                maxLength={2000}
                showCount
              />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    );
  },
);
