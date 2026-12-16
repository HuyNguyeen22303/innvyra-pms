import React, { useCallback, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Col,
  Grid,
  Row,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';
import {
  IdcardOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../store/authStore.ts';
import {
  ROLE_CONFIG,
  type EmployeeItem,
} from '../../types/employees.types.ts';
import { CreateEmployeeModal } from './components/CreateEmployeeModal.tsx';
import { EditEmployeeModal } from './components/EditEmployeeModal.tsx';
import { EmployeeFilterBar } from './components/EmployeeFilterBar.tsx';
import { EmployeeTable } from './components/EmployeeTable.tsx';
import { ResetPasswordModal } from './components/ResetPasswordModal.tsx';
import { ALL_ROLES, useEmployees } from './hooks/useEmployees.ts';

const { Title, Text } = Typography;

const KPI_BODY_STYLE: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
};

export const EmployeesPage: React.FC = () => {
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();

  const isAdminOrManager = ['ADMIN', 'MANAGER'].includes(user?.role || '');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeItem | null>(
    null,
  );
  const [resetPasswordEmployee, setResetPasswordEmployee] =
    useState<EmployeeItem | null>(null);

  const {
    tableEmployees,
    paginationTotal,
    isLoading,
    isFetching,
    isError,
    refetch,
    handleRefreshAll,
    totalAll,
    totalActive,
    totalInactive,
    roleCounts,
    debouncedSearch,
    roleFilter,
    statusFilter,
    sortBy,
    sortOrder,
    currentPage,
    pageSize,
    handleSearchChange,
    handleRoleChange,
    handleRoleTagClick,
    handleStatusChange,
    handleSortChange,
    handleResetFilters,
    handleTablePageChange,
    deactivateEmployee,
    isDeactivatePending,
    activateEmployee,
    isActivatePending,
  } = useEmployees();

  const handleRetry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return (
    <div style={{ padding: '4px 0' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0, color: '#0f172a' }}>
            <TeamOutlined style={{ marginRight: 8, color: '#1b4d3e' }} />
            Quản Lý Nhân Sự & Phân Quyền Tài Khoản
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Danh bạ nhân viên, cấp phát tài khoản đăng nhập và phân quyền nhân
            sự theo cấp bậc.
          </Text>
        </div>

        <Space>
          <Button
            icon={<ReloadOutlined spin={isFetching} />}
            onClick={handleRefreshAll}
          >
            Làm mới
          </Button>

          {isAdminOrManager && (
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
              onClick={() => setIsCreateModalOpen(true)}
            >
              Thêm nhân viên
            </Button>
          )}
        </Space>
      </div>

      <Row
        gutter={[16, 16]}
        className="pms-kpi-row pms-kpi-row--counts"
        style={{ marginBottom: 20 }}
      >
        <Col xs={24} sm={8} md={8}>
          <Card
            size="small"
            className="pms-kpi-card"
            style={{
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              height: '100%',
            }}
            styles={{ body: KPI_BODY_STYLE }}
          >
            <Text
              type="secondary"
              style={{
                fontSize: 12,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              Tổng nhân sự khách sạn
            </Text>
            <div
              style={{
                marginTop: 8,
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
              }}
            >
              <Title level={3} style={{ margin: 0, color: '#1b4d3e' }}>
                {totalAll ?? <Skeleton.Button active size="small" />}
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                thành viên
              </Text>
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} md={8}>
          <Card
            size="small"
            className="pms-kpi-card"
            style={{
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              height: '100%',
            }}
            styles={{ body: KPI_BODY_STYLE }}
          >
            <Text
              type="secondary"
              style={{
                fontSize: 12,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              Đang hoạt động
            </Text>
            <div
              style={{
                marginTop: 8,
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <Title level={3} style={{ margin: 0, color: '#15803d' }}>
                {totalActive ?? <Skeleton.Button active size="small" />}
              </Title>
              <Badge
                status="success"
                text="Sẵn sàng phân việc"
                style={{ fontSize: 12 }}
              />
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} md={8}>
          <Card
            size="small"
            className="pms-kpi-card"
            style={{
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              height: '100%',
            }}
            styles={{ body: KPI_BODY_STYLE }}
          >
            <Text
              type="secondary"
              style={{
                fontSize: 12,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              Đã vô hiệu hóa
            </Text>
            <div
              style={{
                marginTop: 8,
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <Title level={3} style={{ margin: 0, color: '#64748b' }}>
                {totalInactive ?? <Skeleton.Button active size="small" />}
              </Title>
              <Badge
                status="default"
                text="Thu hồi phiên"
                style={{ fontSize: 12 }}
              />
            </div>
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        style={{
          marginBottom: 20,
          borderRadius: 8,
          border: '1px solid #e2e8f0',
          backgroundColor: '#f8fafc',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Space size={6}>
            <IdcardOutlined style={{ color: '#1b4d3e' }} />
            <Text strong style={{ fontSize: 13, color: '#334155' }}>
              Phân bổ nhân lực theo vai trò:
            </Text>
          </Space>

          <Space wrap size={10}>
            {ALL_ROLES.map((role) => {
              const meta = ROLE_CONFIG[role];
              const count = roleCounts[role];
              return (
                <Tag
                  key={role}
                  color={meta.color}
                  style={{
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: 12,
                    cursor: 'pointer',
                    opacity: roleFilter && roleFilter !== role ? 0.4 : 1,
                  }}
                  onClick={() => handleRoleTagClick(role)}
                >
                  <strong>{meta.label}:</strong> {count}
                </Tag>
              );
            })}
          </Space>
        </div>
      </Card>

      <EmployeeFilterBar
        search={debouncedSearch}
        isFetching={isFetching}
        roleFilter={roleFilter}
        statusFilter={statusFilter}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSearchChange={handleSearchChange}
        onRoleChange={handleRoleChange}
        onStatusChange={handleStatusChange}
        onSortChange={handleSortChange}
        onReset={handleResetFilters}
      />

      <EmployeeTable
        employees={tableEmployees}
        loading={isLoading}
        isError={isError}
        currentPage={currentPage}
        pageSize={pageSize}
        total={paginationTotal}
        isXs={screens.xs}
        currentUserId={user?.id}
        currentUserRole={user?.role}
        isAdminOrManager={isAdminOrManager}
        isDeactivatePending={isDeactivatePending}
        isActivatePending={isActivatePending}
        onPageChange={handleTablePageChange}
        onRetry={handleRetry}
        onEdit={setEditingEmployee}
        onResetPassword={setResetPasswordEmployee}
        onDeactivate={deactivateEmployee}
        onActivate={activateEmployee}
      />

      <CreateEmployeeModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />

      <EditEmployeeModal
        open={!!editingEmployee}
        employee={editingEmployee}
        onClose={() => setEditingEmployee(null)}
      />

      <ResetPasswordModal
        open={!!resetPasswordEmployee}
        employee={resetPasswordEmployee}
        onClose={() => setResetPasswordEmployee(null)}
      />
    </div>
  );
};
