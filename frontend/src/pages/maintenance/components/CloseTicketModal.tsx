import React from 'react';
import { Alert, Card, Modal, Space, Tag, Typography } from 'antd';
import { CheckCircleOutlined } from '@ant-design/icons';
import type { MaintenanceTicketItem } from '../../../types/operations.types.ts';

const { Text } = Typography;

export interface CloseTicketModalProps {
  open: boolean;
  ticket: MaintenanceTicketItem | null;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (ticketId: string) => void;
}

export const CloseTicketModal: React.FC<CloseTicketModalProps> = React.memo(
  ({ open, ticket, confirmLoading, onCancel, onConfirm }) => (
    <Modal
      title={
        <Space>
          <CheckCircleOutlined style={{ color: '#52c41a' }} />
          <span>Nghiệm thu & Đóng phiếu sự cố #{ticket?.id}</span>
        </Space>
      }
      open={open}
      onCancel={onCancel}
      onOk={() => {
        if (ticket) {
          onConfirm(ticket.id);
        }
      }}
      okText="Xác nhận Đóng phiếu"
      cancelText="Hủy"
      confirmLoading={confirmLoading}
    >
      <Space
        orientation="vertical"
        size={16}
        style={{ width: '100%', marginTop: 8 }}
      >
        <Alert
          type="success"
          showIcon
          title="Nghiệm thu kỹ thuật"
          description="Xác nhận chất lượng sửa chữa đạt tiêu chuẩn vận hành an toàn. Phiếu sự cố sẽ được đóng chính thức."
        />

        {ticket && (
          <Card
            size="small"
            style={{ background: '#fafafa', borderRadius: 8 }}
          >
            <div style={{ marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Số phòng:{' '}
              </Text>
              <Tag color="#1b4d3e" style={{ fontWeight: 600 }}>
                #{ticket.room.roomNumber}
              </Tag>
            </div>
            <div style={{ marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Tiêu đề sự cố:{' '}
              </Text>
              <Text strong>{ticket.title}</Text>
            </div>
            <div style={{ marginBottom: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Mô tả ban đầu:{' '}
              </Text>
              <div>
                <Text>{ticket.description}</Text>
              </div>
            </div>
            {ticket.resolutionNotes && (
              <div
                style={{
                  marginTop: 8,
                  padding: 8,
                  background: '#f6ffed',
                  border: '1px solid #b7eb8f',
                  borderRadius: 6,
                }}
              >
                <Text
                  type="secondary"
                  style={{
                    fontSize: 12,
                    display: 'block',
                    color: '#389e0d',
                    fontWeight: 600,
                  }}
                >
                  🔧 Kết quả xử lý từ Kỹ thuật viên:
                </Text>
                <Text>{ticket.resolutionNotes}</Text>
              </div>
            )}
          </Card>
        )}
      </Space>
    </Modal>
  ),
);
