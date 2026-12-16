import React from 'react';
import { Button, Form, Modal, Typography } from 'antd';
import type { FormInstance } from 'antd';
import { GuestFormFields } from '../../../components/guests/GuestFormFields.tsx';
import type { GuestDetail } from '../../../types/guests.types.ts';
import type { GuestFormValues } from '../../../utils/guestForm.ts';

const { Text } = Typography;

export interface GuestFormModalProps {
  open: boolean;
  editingGuest: GuestDetail | null;
  form: FormInstance<GuestFormValues>;
  submitting: boolean;
  onSubmit: (values: GuestFormValues) => void;
  onCancel: () => void;
}

export const GuestFormModal: React.FC<GuestFormModalProps> = React.memo(
  ({ open, editingGuest, form, submitting, onSubmit, onCancel }) => (
    <Modal
      title={
        <Text strong style={{ fontSize: 16, color: '#0f172a' }}>
          {editingGuest
            ? `Chỉnh sửa hồ sơ: ${editingGuest.fullName}`
            : 'Thêm hồ sơ khách hàng mới'}
        </Text>
      }
      open={open}
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
      width={680}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onSubmit}
        style={{ marginTop: 16 }}
      >
        <GuestFormFields />

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: 24,
          }}
        >
          <Button onClick={onCancel}>Hủy bỏ</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={submitting}
            style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
          >
            {editingGuest ? 'Lưu thay đổi' : 'Tạo hồ sơ'}
          </Button>
        </div>
      </Form>
    </Modal>
  ),
);
