import React, { useMemo } from 'react';
import {
  Avatar,
  Button,
  Card,
  Empty,
  Popconfirm,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type {
  ColumnsType,
  TablePaginationConfig,
  TableProps,
} from 'antd/es/table';
import {
  CheckCircleOutlined,
  EditOutlined,
  KeyOutlined,
  LockOutlined,
  ReloadOutlined,
  StopOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import {
  ROLE_CONFIG,
  canManageRole,
  type EmployeeItem,
  type Role,
} from '../../../types/employees.types.ts';

const { Paragraph } = Typography;

const TABLE_SCROLL = { x: 1200 };

const ELLIPSIS_TEXT_STYLE: React.CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  minWidth: 0,
  maxWidth: '100%',
};

export interface EmployeeTableProps {
  employees: EmployeeItem[];
  loading: boolean;
  isError: boolean;
  currentPage: number;
  pageSize: number;
  total: number;
  isXs?: boolean;
  currentUserId?: string;
  currentUserRole?: string;
  isAdminOrManager: boolean;
  isDeactivatePending: boolean;
  isActivatePending: boolean;
  onPageChange: (page: number, size: number) => void;
  onRetry: () => void;
  onEdit: (employee: EmployeeItem) => void;
  onResetPassword: (employee: EmployeeItem) => void;
  onDeactivate: (id: string) => void;
  onActivate: (id: string) => void;
}

export const EmployeeTable: React.FC<EmployeeTableProps> = React.memo(
  ({
    employees,
    loading,
    isError,
    currentPage,
    pageSize,
    total,
    isXs,
    currentUserId,
    currentUserRole,
    isAdminOrManager,
    isDeactivatePending,
    isActivatePending,
    onPageChange,
    onRetry,
    onEdit,
    onResetPassword,
    onDeactivate,
    onActivate,
  }) => {
    const columns = useMemo<ColumnsType<EmployeeItem>>(
      () => [
        {
          title: 'Họ tên & Tên đăng nhập',
          key: 'nameAndUser',
          width: 320,
          render: (_, record) => {
            const initial = record.fullName.trim().charAt(0).toUpperCase();
            const config = ROLE_CONFIG[record.role] || ROLE_CONFIG.RECEPTIONIST;
            const isSelf = String(record.id) === String(currentUserId);
            const usernameLabel = `@${record.username}`;

            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  width: '100%',
                  minWidth: 0,
                }}
              >
                <Avatar
                  style={{
                    backgroundColor: config.badgeBg,
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  {initial}
                </Avatar>
                <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      minWidth: 0,
                    }}
                  >
                    <span
                      title={record.fullName}
                      style={{
                        ...ELLIPSIS_TEXT_STYLE,
                        flex: '0 1 auto',
                        color: '#0f172a',
                        fontSize: 14,
                        fontWeight: 600,
                      }}
                    >
                      {record.fullName}
                    </span>
                    {isSelf && (
                      <Tag
                        color="cyan"
                        style={{
                          flexShrink: 0,
                          fontSize: 10,
                          lineHeight: '18px',
                          padding: '0 4px',
                          margin: 0,
                        }}
                      >
                        Bạn
                      </Tag>
                    )}
                  </div>
                  <span
                    title={usernameLabel}
                    style={{
                      ...ELLIPSIS_TEXT_STYLE,
                      fontSize: 12,
                      fontFamily: 'monospace',
                      color: '#64748b',
                    }}
                  >
                    {usernameLabel}
                  </span>
                </div>
              </div>
            );
          },
        },
        {
          title: 'Vai trò & Cấp bậc',
          dataIndex: 'role',
          key: 'role',
          width: 180,
          render: (role: Role) => {
            const config = ROLE_CONFIG[role];
            return (
              <Tag
                color={config.color}
                style={{
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontWeight: 600,
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                }}
              >
                {config.label}
              </Tag>
            );
          },
        },
        {
          title: 'Địa chỉ Email',
          dataIndex: 'email',
          key: 'email',
          width: 220,
          render: (email: string | null) =>
            email ? (
              <span
                title={email}
                style={{ ...ELLIPSIS_TEXT_STYLE, fontSize: 13, color: '#334155' }}
              >
                {email}
              </span>
            ) : (
              <span
                style={{
                  fontSize: 12,
                  color: '#94a3b8',
                  fontStyle: 'italic',
                  whiteSpace: 'nowrap',
                }}
              >
                Chưa có email
              </span>
            ),
        },
        {
          title: 'Trạng thái tài khoản',
          dataIndex: 'isActive',
          key: 'isActive',
          width: 170,
          render: (isActive: boolean) =>
            isActive ? (
              <Tag
                color="success"
                icon={<CheckCircleOutlined />}
                style={{ padding: '2px 8px', whiteSpace: 'nowrap' }}
              >
                Đang hoạt động
              </Tag>
            ) : (
              <Tag
                color="default"
                icon={<StopOutlined />}
                style={{ padding: '2px 8px', whiteSpace: 'nowrap' }}
              >
                Đã vô hiệu hóa
              </Tag>
            ),
        },
        {
          title: 'Ngày tạo hồ sơ',
          dataIndex: 'createdAt',
          key: 'createdAt',
          width: 160,
          render: (createdAt: string) => (
            <span
              style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}
            >
              {dayjs(createdAt).format('DD/MM/YYYY HH:mm')}
            </span>
          ),
        },
        {
          title: 'Hành động',
          key: 'actions',
          width: 150,
          fixed: isXs ? false : 'right',
          render: (_, record) => {
            const isSelf = String(record.id) === String(currentUserId);
            const canManage = canManageRole(currentUserRole, record.role);
            const canEdit = isAdminOrManager && canManage;
            const canResetPassword = isAdminOrManager && canManage;
            const canDeactivate =
              isAdminOrManager && record.isActive && !isSelf && canManage;
            const canActivate =
              isAdminOrManager && !record.isActive && !isSelf && canManage;

            return (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Tooltip
                  title={
                    !canManage
                      ? 'Cấp bậc nhân viên này bằng hoặc cao hơn bạn (không được chỉnh sửa).'
                      : 'Chỉnh sửa họ tên, email hoặc vai trò'
                  }
                >
                  <Button
                    type="text"
                    size="small"
                    aria-label={
                      canEdit
                        ? 'Chỉnh sửa nhân viên'
                        : 'Không có quyền chỉnh sửa nhân viên'
                    }
                    icon={
                      <EditOutlined
                        style={{ color: canEdit ? '#1b4d3e' : '#cbd5e1' }}
                      />
                    }
                    disabled={!canEdit}
                    onClick={() => onEdit(record)}
                  />
                </Tooltip>

                <Tooltip
                  title={
                    !canManage
                      ? 'Cấp bậc nhân viên này bằng hoặc cao hơn bạn (không thể đặt lại mật khẩu).'
                      : 'Cấp lại mật khẩu đăng nhập & thu hồi các phiên cũ'
                  }
                >
                  <Button
                    type="text"
                    size="small"
                    aria-label={
                      canResetPassword
                        ? 'Đặt lại mật khẩu'
                        : 'Không có quyền đặt lại mật khẩu'
                    }
                    icon={
                      <KeyOutlined
                        style={{
                          color: canResetPassword ? '#d97706' : '#cbd5e1',
                        }}
                      />
                    }
                    disabled={!canResetPassword}
                    onClick={() => onResetPassword(record)}
                  />
                </Tooltip>

                {record.isActive ? (
                  <Tooltip
                    title={
                      isSelf
                        ? 'Bạn không thể tự vô hiệu hóa tài khoản của chính mình.'
                        : !canManage
                          ? 'Không thể vô hiệu hóa nhân viên có cấp bậc bằng hoặc cao hơn.'
                          : 'Vô hiệu hóa tài khoản & thu hồi mọi phiên đăng nhập'
                    }
                  >
                    {canDeactivate ? (
                      <Popconfirm
                        title="Vô hiệu hóa tài khoản?"
                        description={
                          <div style={{ maxWidth: 280 }}>
                            <Paragraph style={{ margin: 0, fontSize: 13 }}>
                              Tài khoản của <strong>{record.fullName}</strong>{' '}
                              sẽ bị khóa. Toàn bộ phiên đăng nhập của nhân viên
                              sẽ bị thu hồi ngay lập tức.
                            </Paragraph>
                          </div>
                        }
                        onConfirm={() => onDeactivate(record.id)}
                        okText="Xác nhận khóa"
                        cancelText="Hủy"
                        okButtonProps={{
                          danger: true,
                          loading: isDeactivatePending,
                        }}
                      >
                        <Button
                          type="text"
                          danger
                          size="small"
                          aria-label="Vô hiệu hóa tài khoản"
                          icon={<LockOutlined />}
                        />
                      </Popconfirm>
                    ) : (
                      <Button
                        type="text"
                        disabled
                        size="small"
                        aria-label="Không thể vô hiệu hóa tài khoản"
                        icon={<LockOutlined style={{ color: '#cbd5e1' }} />}
                      />
                    )}
                  </Tooltip>
                ) : (
                  <Tooltip
                    title={
                      isSelf
                        ? 'Không thể tự mở lại tài khoản của chính mình.'
                        : !canManage
                          ? 'Không thể mở lại tài khoản cho nhân viên có cấp bậc bằng hoặc cao hơn.'
                          : 'Mở lại tài khoản nhân viên & cho phép đăng nhập lại'
                    }
                  >
                    {canActivate ? (
                      <Popconfirm
                        title="Mở lại tài khoản nhân viên?"
                        description={
                          <div style={{ maxWidth: 280 }}>
                            <Paragraph style={{ margin: 0, fontSize: 13 }}>
                              Tài khoản của <strong>{record.fullName}</strong>{' '}
                              sẽ được kích hoạt trở lại để tiếp tục đăng nhập và
                              làm việc bình thường.
                            </Paragraph>
                          </div>
                        }
                        onConfirm={() => onActivate(record.id)}
                        okText="Mở lại tài khoản"
                        cancelText="Hủy"
                        okButtonProps={{
                          style: {
                            backgroundColor: '#15803d',
                            borderColor: '#15803d',
                          },
                          loading: isActivatePending,
                        }}
                      >
                        <Button
                          type="text"
                          size="small"
                          aria-label="Mở lại tài khoản"
                          icon={<UnlockOutlined style={{ color: '#15803d' }} />}
                        />
                      </Popconfirm>
                    ) : (
                      <Button
                        type="text"
                        disabled
                        size="small"
                        aria-label="Không thể mở lại tài khoản"
                        icon={<UnlockOutlined style={{ color: '#cbd5e1' }} />}
                      />
                    )}
                  </Tooltip>
                )}
              </div>
            );
          },
        },
      ],
      [
        currentUserId,
        currentUserRole,
        isActivatePending,
        isAdminOrManager,
        isDeactivatePending,
        isXs,
        onActivate,
        onDeactivate,
        onEdit,
        onResetPassword,
      ],
    );

    const pagination = useMemo<TablePaginationConfig>(
      () => ({
        current: currentPage,
        pageSize,
        total,
        showSizeChanger: true,
        pageSizeOptions: ['10', '20', '50', '100'],
        showTotal: (t, range) => `${range[0]}-${range[1]} của ${t} nhân viên`,
        onChange: onPageChange,
      }),
      [currentPage, pageSize, total, onPageChange],
    );

    const locale = useMemo<TableProps<EmployeeItem>['locale']>(
      () => ({
        emptyText: isError ? (
          <div style={{ padding: '30px 0' }}>
            <Paragraph type="danger">
              Có lỗi khi tải danh sách nhân viên từ máy chủ.
            </Paragraph>
            <Button onClick={onRetry} icon={<ReloadOutlined />}>
              Thử lại
            </Button>
          </div>
        ) : (
          <Empty
            description="Không tìm thấy nhân viên nào phù hợp với bộ lọc."
            style={{ padding: '30px 0' }}
          />
        ),
      }),
      [isError, onRetry],
    );

    return (
      <Card
        styles={{ body: { padding: 0 } }}
        style={{
          borderRadius: 8,
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        <Table<EmployeeItem>
          columns={columns}
          dataSource={employees}
          rowKey="id"
          loading={loading}
          scroll={TABLE_SCROLL}
          locale={locale}
          pagination={pagination}
        />
      </Card>
    );
  },
);
