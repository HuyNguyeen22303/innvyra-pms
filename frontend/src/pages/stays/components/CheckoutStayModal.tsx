import React from 'react';
import { Card, Descriptions, Space, Typography } from 'antd';
import { LogoutOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { ReasonConfirmModal } from '../../../components/modals/ReasonConfirmModal.tsx';
import type { StaySummaryItem } from '../../../types/stays.types.ts';

const { Text } = Typography;

export interface CheckoutStayModalProps {
  open: boolean;
  stay: StaySummaryItem | null;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (stayId: string, notes?: string | null) => void;
}

export const CheckoutStayModal: React.FC<CheckoutStayModalProps> = React.memo(
  ({ open, stay, confirmLoading, onCancel, onConfirm }) => {
    if (!stay) return null;

    return (
      <ReasonConfirmModal
        open={open}
        title={
          <Space>
            <LogoutOutlined style={{ color: '#cf1322' }} />
            <span>
              Xác nhận Trả phòng (Check-out) - Phòng #{stay.room.roomNumber}
            </span>
          </Space>
        }
        okText="Xác nhận Trả phòng"
        okButtonProps={{ danger: true }}
        confirmLoading={confirmLoading}
        alert={{
          type: 'warning',
          title: 'Quy trình dọn buồng phòng',
          description: `Khi xác nhận trả phòng, phòng #${stay.room.roomNumber} sẽ tự động chuyển sang trạng thái Chờ dọn để bộ phận Buồng phòng tiến hành vệ sinh và thiết lập lại vật tư cho khách kế tiếp.`,
        }}
        extraContent={
          <Card size="small" style={{ borderRadius: 8, background: '#fafafa' }}>
            <Descriptions size="small" column={1} bordered={false}>
              <Descriptions.Item label="Khách lưu trú">
                <Text strong>{stay.bookerGuest?.fullName}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Hạng phòng">
                {stay.roomType.name}
              </Descriptions.Item>
              <Descriptions.Item label="Giờ nhận phòng">
                {dayjs(stay.actualCheckinAt).format('DD/MM/YYYY HH:mm')}
              </Descriptions.Item>
            </Descriptions>
          </Card>
        }
        fieldLabel="Ghi chú khi trả phòng:"
        placeholder="VD: Kiểm tra mini-bar đầy đủ, khách hoàn trả đủ 2 thẻ phòng, không có hư hỏng..."
        rows={3}
        required={false}
        onCancel={onCancel}
        onConfirm={(notes) => onConfirm(stay.stayId, notes || null)}
      />
    );
  },
);
