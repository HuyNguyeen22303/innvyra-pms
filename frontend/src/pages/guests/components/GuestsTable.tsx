import React, { useMemo } from 'react';
import {
  Avatar,
  Button,
  Card,
  Popconfirm,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  GlobalOutlined,
  MailOutlined,
  PhoneOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import type { GuestSummary } from '../../../types/guests.types.ts';

const { Text } = Typography;

export interface GuestsTableProps {
  guests: GuestSummary[];
  loading: boolean;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  hasActiveFilter: boolean;
  canWrite: boolean;
  canDelete: boolean;
  isAccountant: boolean;
  onViewDetail: (record: GuestSummary) => void;
  onEdit: (record: GuestSummary) => void;
  onDelete: (id: string) => void;
}

export const GuestsTable: React.FC<GuestsTableProps> = React.memo(
  ({
    guests,
    loading,
    pageSize,
    onPageSizeChange,
    hasActiveFilter,
    canWrite,
    canDelete,
    isAccountant,
    onViewDetail,
    onEdit,
    onDelete,
  }) => {
    const columns = useMemo<ColumnsType<GuestSummary>>(
      () => [
        {
          title: 'Mã khách',
          dataIndex: 'id',
          key: 'id',
          width: 110,
          render: (id: string) => (
            <span
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                color: '#1b4d3e',
                backgroundColor: '#ecfdf5',
                padding: '2px 8px',
                borderRadius: 6,
                border: '1px solid #a7f3d0',
              }}
            >
              #{id}
            </span>
          ),
        },
        {
          title: 'Họ và tên khách hàng',
          dataIndex: 'fullName',
          key: 'fullName',
          width: 200,
          render: (fullName: string) => (
            <Space align="center" style={{ whiteSpace: 'nowrap' }}>
              <Avatar
                style={{
                  backgroundColor: '#1b4d3e',
                  color: '#ffffff',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                {fullName.charAt(0).toUpperCase()}
              </Avatar>
              <div>
                <Text
                  strong
                  style={{ color: '#0f172a', fontSize: 13, whiteSpace: 'nowrap' }}
                >
                  {fullName}
                </Text>
              </div>
            </Space>
          ),
        },
        {
          title: 'Số điện thoại',
          dataIndex: 'phone',
          key: 'phone',
          width: 150,
          render: (phone?: string | null) =>
            isAccountant ? (
              <Text
                type="secondary"
                italic
                style={{ fontSize: 12, whiteSpace: 'nowrap' }}
              >
                🔒 Đã mã hóa
              </Text>
            ) : phone ? (
              <Space size={4} style={{ whiteSpace: 'nowrap' }}>
                <PhoneOutlined style={{ color: '#0284c7', fontSize: 12 }} />
                <span style={{ color: '#334155', fontWeight: 500 }}>
                  {phone}
                </span>
              </Space>
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>
                —
              </Text>
            ),
        },
        {
          title: 'Email',
          dataIndex: 'email',
          key: 'email',
          width: 220,
          render: (email?: string | null) =>
            isAccountant ? (
              <Text
                type="secondary"
                italic
                style={{ fontSize: 12, whiteSpace: 'nowrap' }}
              >
                🔒 Đã mã hóa
              </Text>
            ) : email ? (
              <Space size={4} style={{ whiteSpace: 'nowrap' }}>
                <MailOutlined style={{ color: '#64748b', fontSize: 12 }} />
                <a
                  href={`mailto:${email}`}
                  style={{ color: '#0369a1', fontSize: 12 }}
                >
                  {email}
                </a>
              </Space>
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>
                —
              </Text>
            ),
        },
        {
          title: 'Quốc tịch',
          dataIndex: 'nationality',
          key: 'nationality',
          width: 140,
          render: (nationality?: string | null) => {
            const isVN =
              !nationality ||
              nationality === 'Việt Nam' ||
              nationality === 'Vietnam';
            return (
              <Tag color={isVN ? 'green' : 'blue'} icon={<GlobalOutlined />}>
                {nationality || 'Việt Nam'}
              </Tag>
            );
          },
        },
        {
          title: 'Ngày tạo hồ sơ',
          dataIndex: 'createdAt',
          key: 'createdAt',
          width: 160,
          render: (date?: string) =>
            date ? (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {dayjs(date).format('DD/MM/YYYY HH:mm')}
              </Text>
            ) : (
              '—'
            ),
        },
        {
          title: 'Thao tác',
          key: 'actions',
          width: 150,
          align: 'center',
          render: (_: unknown, record: GuestSummary) => (
            <Space size="small">
              <Tooltip title="Xem chi tiết hồ sơ định danh">
                <Button
                  type="text"
                  icon={<EyeOutlined style={{ color: '#0369a1' }} />}
                  onClick={() => onViewDetail(record)}
                />
              </Tooltip>

              {canWrite && (
                <Tooltip title="Chỉnh sửa thông tin">
                  <Button
                    type="text"
                    icon={<EditOutlined style={{ color: '#1b4d3e' }} />}
                    onClick={() => onEdit(record)}
                  />
                </Tooltip>
              )}

              {canDelete && (
                <Popconfirm
                  title="Lưu trữ / Xóa hồ sơ này?"
                  description="Hồ sơ sẽ được đánh dấu xóa mềm và lưu lại lịch sử thao tác."
                  onConfirm={() => onDelete(record.id)}
                  okText="Đồng ý xóa"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                >
                  <Tooltip title="Xóa hồ sơ">
                    <Button type="text" danger icon={<DeleteOutlined />} />
                  </Tooltip>
                </Popconfirm>
              )}
            </Space>
          ),
        },
      ],
      [canDelete, canWrite, isAccountant, onDelete, onEdit, onViewDetail],
    );

    return (
      <Card
        variant="outlined"
        style={{
          borderRadius: 12,
          borderColor: '#cbd5e1',
          boxShadow: '0 2px 6px rgba(15,23,42,0.04)',
        }}
      >
        <Table
          dataSource={guests}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            pageSize,
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            onChange: (_page, size) => onPageSizeChange(size),
          }}
          size="middle"
          scroll={{ x: 1050 }}
          locale={{
            emptyText: hasActiveFilter
              ? 'Không tìm thấy hồ sơ khách hàng phù hợp.'
              : 'Chưa có hồ sơ khách hàng nào.',
          }}
        />
      </Card>
    );
  },
);
