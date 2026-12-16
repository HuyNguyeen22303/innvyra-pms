import React, { useState } from 'react';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Descriptions,
  Divider,
  Drawer,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  IdcardOutlined,
  InfoCircleOutlined,
  PhoneOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type {
  DocumentType,
  GuestDetail,
  GuestGender,
} from '../../../types/guests.types.ts';

const { Text, Paragraph } = Typography;

const getDocTypeLabel = (type?: DocumentType | null) => {
  switch (type) {
    case 'NATIONAL_ID':
      return 'CCCD / CMND';
    case 'PASSPORT':
      return 'Hộ chiếu';
    case 'DRIVER_LICENSE':
      return 'Bằng lái xe';
    case 'OTHER':
      return 'Giấy tờ khác';
    default:
      return 'Chưa khai báo';
  }
};

const getGenderLabel = (gender?: GuestGender | null) => {
  switch (gender) {
    case 'MALE':
      return 'Nam';
    case 'FEMALE':
      return 'Nữ';
    case 'OTHER':
      return 'Khác';
    default:
      return 'Chưa chọn';
  }
};

interface GuestDetailBodyProps {
  guestDetail: GuestDetail;
  isAccountant: boolean;
}

const GuestDetailBody: React.FC<GuestDetailBodyProps> = ({
  guestDetail,
  isAccountant,
}) => {
  const [showDocumentNumber, setShowDocumentNumber] = useState(false);

  const maskDocument = (doc?: string | null) => {
    if (!doc) return '—';
    if (showDocumentNumber) return doc;
    if (doc.length <= 5) return '*****';
    return `${doc.slice(0, 5)}******`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '16px 20px',
          background: '#f8fafc',
          borderRadius: 10,
          border: '1px solid #e2e8f0',
        }}
      >
        <Avatar
          size={58}
          style={{ backgroundColor: '#1b4d3e', fontSize: 24, fontWeight: 700 }}
        >
          {guestDetail.fullName.charAt(0).toUpperCase()}
        </Avatar>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
            {guestDetail.fullName}
          </div>
          <div style={{ marginTop: 4 }}>
            <Tag color="cyan">Mã khách: #{guestDetail.id}</Tag>
            <Tag color="green">{guestDetail.nationality || 'Việt Nam'}</Tag>
            <Tag>{getGenderLabel(guestDetail.gender)}</Tag>
          </div>
        </div>
      </div>

      <Card
        size="small"
        title={
          <Space>
            <SafetyCertificateOutlined style={{ color: '#15803d' }} />
            <Text strong>Giấy tờ tùy thân (Mã hóa an toàn AES-GCM)</Text>
          </Space>
        }
        style={{ borderRadius: 8, borderColor: '#cbd5e1' }}
      >
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label="Loại giấy tờ">
            <Tag color="purple">
              {getDocTypeLabel(guestDetail.documentType)}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="Số định danh">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  fontSize: 14,
                  color: '#0f172a',
                  backgroundColor: '#f1f5f9',
                  padding: '2px 8px',
                  borderRadius: 4,
                }}
              >
                {maskDocument(guestDetail.documentNumber)}
              </span>
              {guestDetail.documentNumber && !isAccountant && (
                <Button
                  type="text"
                  size="small"
                  icon={
                    showDocumentNumber ? (
                      <EyeInvisibleOutlined style={{ color: '#64748b' }} />
                    ) : (
                      <EyeOutlined style={{ color: '#0284c7' }} />
                    )
                  }
                  onClick={() => setShowDocumentNumber((prev) => !prev)}
                >
                  {showDocumentNumber ? 'Ẩn số' : 'Hiện số'}
                </Button>
              )}
            </div>
          </Descriptions.Item>
          <Descriptions.Item label="Ngày sinh">
            {guestDetail.dateOfBirth
              ? dayjs(guestDetail.dateOfBirth).format('DD/MM/YYYY')
              : 'Chưa cập nhật'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card
        size="small"
        title={
          <Space>
            <PhoneOutlined style={{ color: '#0284c7' }} />
            <Text strong>Thông tin liên lạc & Cư trú</Text>
          </Space>
        }
        style={{ borderRadius: 8, borderColor: '#cbd5e1' }}
      >
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label="Số điện thoại">
            {isAccountant ? (
              <Text type="secondary" italic>
                🔒 Ẩn theo quyền kế toán
              </Text>
            ) : (
              guestDetail.phone || 'Chưa cung cấp'
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Email">
            {isAccountant ? (
              <Text type="secondary" italic>
                🔒 Ẩn theo quyền kế toán
              </Text>
            ) : (
              guestDetail.email || 'Chưa cung cấp'
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Địa chỉ">
            {isAccountant ? (
              <Text type="secondary" italic>
                🔒 Ẩn theo quyền kế toán
              </Text>
            ) : (
              guestDetail.address || 'Chưa cung cấp'
            )}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {guestDetail.notes && !isAccountant && (
        <Card
          size="small"
          title={
            <Space>
              <InfoCircleOutlined style={{ color: '#d97706' }} />
              <Text strong>Ghi chú phục vụ & Đặc quyền</Text>
            </Space>
          }
          style={{ borderRadius: 8, borderColor: '#cbd5e1' }}
        >
          <Paragraph style={{ margin: 0, color: '#334155', fontSize: 13 }}>
            {guestDetail.notes}
          </Paragraph>
        </Card>
      )}

      <Divider style={{ margin: '8px 0' }} />

      <div style={{ fontSize: 11, color: '#94a3b8' }}>
        <div>
          Ngày khởi tạo hồ sơ:{' '}
          {dayjs(guestDetail.createdAt).format('DD/MM/YYYY HH:mm:ss')}
        </div>
        {guestDetail.updatedAt && (
          <div>
            Lần sửa đổi gần nhất:{' '}
            {dayjs(guestDetail.updatedAt).format('DD/MM/YYYY HH:mm:ss')}
          </div>
        )}
      </div>
    </div>
  );
};

export interface GuestDetailDrawerProps {
  open: boolean;
  isXs?: boolean;
  isLoading: boolean;
  guestDetail?: GuestDetail;
  canWrite: boolean;
  isAccountant: boolean;
  onClose: () => void;
  onEdit: (detail: GuestDetail) => void;
}

export const GuestDetailDrawer: React.FC<GuestDetailDrawerProps> = React.memo(
  ({
    open,
    isXs,
    isLoading,
    guestDetail,
    canWrite,
    isAccountant,
    onClose,
    onEdit,
  }) => (
    <Drawer
      title={
        <Space>
          <IdcardOutlined style={{ color: '#1b4d3e', fontSize: 18 }} />
          <Text strong style={{ fontSize: 16 }}>
            Hồ sơ định danh khách hàng #{guestDetail?.id}
          </Text>
        </Space>
      }
      placement="right"
      size={isXs ? '100%' : 560}
      open={open}
      onClose={onClose}
      extra={
        canWrite &&
        guestDetail && (
          <Button
            type="primary"
            icon={<EditOutlined />}
            onClick={() => onEdit(guestDetail)}
            style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
          >
            Sửa hồ sơ
          </Button>
        )
      }
    >
      {isLoading ? (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <Text type="secondary">Đang tải hồ sơ bảo mật...</Text>
        </div>
      ) : guestDetail ? (
        <GuestDetailBody
          key={`${guestDetail.id}-${open ? 'open' : 'closed'}`}
          guestDetail={guestDetail}
          isAccountant={isAccountant}
        />
      ) : (
        <Alert title="Không tìm thấy hồ sơ khách hàng." type="error" />
      )}
    </Drawer>
  ),
);
