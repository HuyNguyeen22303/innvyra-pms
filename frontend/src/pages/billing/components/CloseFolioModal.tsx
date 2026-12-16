import React from 'react';
import { Alert, Modal, Space, Typography } from 'antd';
import { LockOutlined } from '@ant-design/icons';

const { Text } = Typography;

export interface CloseFolioModalProps {
  open: boolean;
  folioId?: string;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const CloseFolioModal: React.FC<CloseFolioModalProps> = React.memo(
  ({ open, folioId, confirmLoading, onCancel, onConfirm }) => (
    <Modal
      title={
        <Space>
          <LockOutlined style={{ color: '#cf1322' }} />
          <span>Quyết toán và Đóng Sổ công nợ Folio #{folioId}</span>
        </Space>
      }
      open={open}
      onCancel={onCancel}
      onOk={onConfirm}
      okText="Xác nhận Đóng Folio"
      cancelText="Hủy"
      okButtonProps={{ danger: true }}
      confirmLoading={confirmLoading}
    >
      <Space orientation="vertical" size={14} style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          title="Điều kiện bắt buộc để đóng Folio"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>
                Số dư còn lại phải đúng bằng 0 ₫ sau khi xử lý xong các khoản
                thu/hoàn.
              </li>
              <li>
                Không còn yêu cầu dịch vụ nào đang ở trạng thái REQUESTED.
              </li>
              <li>
                Đơn đã checkout, hủy hoặc không đến; không còn lượt lưu trú đang
                hoạt động.
              </li>
              <li>Không còn giao dịch thanh toán đang chờ xác nhận.</li>
            </ul>
          }
        />
        <Text>
          Khi Sổ công nợ Folio đã đóng, hệ thống sẽ khóa toàn bộ và không cho
          phép ghi nhận thêm bất kỳ khoản phí hoặc thanh toán nào nữa.
        </Text>
      </Space>
    </Modal>
  ),
);
