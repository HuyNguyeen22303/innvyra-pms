import React, { useMemo } from 'react';
import { Button, Card, Col, Row, Select, Spin } from 'antd';
import { FilterOutlined, SearchOutlined } from '@ant-design/icons';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ROLE_CONFIG, type Role } from '../../../types/employees.types.ts';
import {
  ALL_ROLES,
  type EmployeeSortField,
  type EmployeeSortOrder,
} from '../hooks/useEmployees.ts';

type SortOptionValue = `${EmployeeSortField}-${EmployeeSortOrder}`;

const SORT_OPTIONS: { value: SortOptionValue; label: string }[] = [
  { value: 'fullName-asc', label: 'Tên: A ➔ Z' },
  { value: 'fullName-desc', label: 'Tên: Z ➔ A' },
  { value: 'createdAt-desc', label: 'Mới tạo gần đây' },
  { value: 'createdAt-asc', label: 'Tạo lâu nhất' },
  { value: 'username-asc', label: 'Username: A ➔ Z' },
];

const SORT_MAP: Record<SortOptionValue, [EmployeeSortField, EmployeeSortOrder]> = {
  'fullName-asc': ['fullName', 'asc'],
  'fullName-desc': ['fullName', 'desc'],
  'createdAt-desc': ['createdAt', 'desc'],
  'createdAt-asc': ['createdAt', 'asc'],
  'username-asc': ['username', 'asc'],
  'username-desc': ['username', 'desc'],
};

export interface EmployeeFilterBarProps {
  search: string;
  isFetching: boolean;
  roleFilter?: Role;
  statusFilter?: boolean;
  sortBy: EmployeeSortField;
  sortOrder: EmployeeSortOrder;
  onSearchChange: (val: string) => void;
  onRoleChange: (role: Role | undefined) => void;
  onStatusChange: (status: boolean | undefined) => void;
  onSortChange: (field: EmployeeSortField, order: EmployeeSortOrder) => void;
  onReset: () => void;
}

export const EmployeeFilterBar: React.FC<EmployeeFilterBarProps> = React.memo(
  ({
    search,
    isFetching,
    roleFilter,
    statusFilter,
    sortBy,
    sortOrder,
    onSearchChange,
    onRoleChange,
    onStatusChange,
    onSortChange,
    onReset,
  }) => {
    const searchPrefix = useMemo(
      () => <SearchOutlined style={{ color: '#94a3b8' }} />,
      [],
    );

    const roleOptions = useMemo(
      () => [
        { value: 'ALL', label: 'Tất cả chức danh' },
        ...ALL_ROLES.map((r) => ({
          value: r,
          label: ROLE_CONFIG[r].label,
        })),
      ],
      [],
    );

    return (
      <Card
        size="small"
        style={{
          marginBottom: 16,
          borderRadius: 8,
          border: '1px solid #e2e8f0',
        }}
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} sm={12} md={7}>
            <DebouncedSearchInput
              placeholder="Tìm theo họ tên, username hoặc email..."
              prefix={searchPrefix}
              suffix={isFetching ? <Spin size="small" /> : undefined}
              aria-busy={isFetching}
              value={search}
              allowClear
              onChange={onSearchChange}
            />
          </Col>

          <ResponsiveFilters
            activeCount={Number(!!roleFilter) + Number(statusFilter !== undefined)}
            onReset={onReset}
          >
            <Col xs={12} sm={6} md={5}>
              <Select
                style={{ width: '100%' }}
                placeholder="Lọc theo vai trò"
                value={roleFilter || 'ALL'}
                onChange={(val) =>
                  onRoleChange(val === 'ALL' ? undefined : (val as Role))
                }
                options={roleOptions}
              />
            </Col>

            <Col xs={12} sm={6} md={4}>
              <Select
                style={{ width: '100%' }}
                placeholder="Trạng thái"
                value={
                  statusFilter === undefined
                    ? 'ALL'
                    : statusFilter
                      ? 'ACTIVE'
                      : 'INACTIVE'
                }
                onChange={(val) => {
                  if (val === 'ALL') onStatusChange(undefined);
                  else if (val === 'ACTIVE') onStatusChange(true);
                  else onStatusChange(false);
                }}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: 'ACTIVE', label: '● Đang hoạt động' },
                  { value: 'INACTIVE', label: '🔒 Đã vô hiệu hóa' },
                ]}
              />
            </Col>

            <Col xs={16} sm={8} md={5}>
              <Select<SortOptionValue>
                style={{ width: '100%' }}
                value={`${sortBy}-${sortOrder}`}
                onChange={(val) => {
                  const [sb, so] = SORT_MAP[val];
                  onSortChange(sb, so);
                }}
                options={SORT_OPTIONS}
              />
            </Col>

            <Col xs={8} sm={4} md={3} style={{ textAlign: 'right' }}>
              <Button icon={<FilterOutlined />} onClick={onReset}>
                Đặt lại
              </Button>
            </Col>
          </ResponsiveFilters>
        </Row>
      </Card>
    );
  },
);
