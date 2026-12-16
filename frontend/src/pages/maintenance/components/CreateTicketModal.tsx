import React from 'react';
import { Form, Input, Modal, Select, Space } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type {
  CreateMaintenanceTicketDto,
  MaintenancePriority,
} from '../../../types/operations.types.ts';
import type { RoomSelectOption } from '../hooks/useMaintenanceLookups.ts';
import { TICKET_PRIORITY_CREATE_OPTIONS } from '../maintenance.constants.ts';

interface CreateTicketFormValues {
  roomId: string;
  title: string;
  priority: MaintenancePriority;
  description: string;
}

export interface CreateTicketModalProps {
  open: boolean;
  roomOptions: RoomSelectOption[];
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (dto: CreateMaintenanceTicketDto) => void;
}

export const CreateTicketModal: React.FC<CreateTicketModalProps> = React.memo(
  ({ open, roomOptions, confirmLoading, onCancel, onSubmit }) => {
    const [form] = Form.useForm<CreateTicketFormValues>();

    const handleCancel = () => {
      form.resetFields();
      onCancel();
    };

    const handleFinish = (values: CreateTicketFormValues) => {
      onSubmit({
        roomId: values.roomId,
        title: values.title.trim(),
        description: values.description.trim(),
        priority: values.priority,
      });
    };

    return (
      <Modal
        title={
          <Space>
            <PlusOutlined style={{ color: '#fa8c16' }} />
            <span>Báo cáo sự cố kỹ thuật phòng</span>
          </Space>
        }
        open={open}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Gửi báo cáo"
        cancelText="Hủy"
        confirmLoading={confirmLoading}
        afterClose={() => form.resetFields()}
      >
        <Form<CreateTicketFormValues>
          form={form}
          layout="vertical"
          initialValues={{ priority: 'NORMAL' }}
          onFinish={handleFinish}
        >
          <Form.Item
            name="roomId"
            label="Chọn phòng xảy ra sự cố"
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
            name="title"
            label="Tiêu đề sự cố"
            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề sự cố' }]}
          >
            <Input
              placeholder="VD: Điều hòa không lạnh, Vòi sen bị rỉ nước, Cửa ban công kẹt..."
              maxLength={200}
            />
          </Form.Item>

          <Form.Item
            name="priority"
            label="Mức độ ưu tiên"
            rules={[{ required: true }]}
          >
            <Select options={TICKET_PRIORITY_CREATE_OPTIONS} />
          </Form.Item>

          <div style={{ paddingBottom: 16 }}>
            <Form.Item
              name="description"
              label="Mô tả chi tiết sự cố"
              rules={[
                { required: true, message: 'Vui lòng mô tả chi tiết sự cố' },
              ]}
            >
              <Input.TextArea
                rows={4}
                placeholder="Mô tả hiện tượng, vị trí chính xác và thời điểm phát hiện sự cố..."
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
