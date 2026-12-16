import React, { useCallback, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Grid,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  EditOutlined,
  EyeOutlined,
  FormOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { inventoryApi } from '../../../api/inventory.api.ts';
import { materialTypeLabels } from '../../../api/supplies.api.ts';
import { DebouncedSearchInput } from '../../../components/DebouncedSearchInput.tsx';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { useAuthStore } from '../../../store/authStore.ts';
import type {
  InventoryItemView,
  UpdateItemDto,
} from '../../../types/inventory.types.ts';
import { formatInventoryQuantity } from '../../../utils/inventoryQuantity.ts';
import { useInventoryItems } from '../hooks/useInventoryItems.ts';
import { InventoryCodeCell } from './InventoryCodeCell.tsx';
import { InventoryItemFormModal } from './InventoryItemFormModal.tsx';
import { ItemDetailModal } from './ItemDetailModal.tsx';
import { StockAdjustmentModal } from './StockAdjustmentModal.tsx';

const { Text, Paragraph } = Typography;

export const InventoryItemsTab: React.FC = () => {
  const screens = Grid.useBreakpoint();
  const { user } = useAuthStore();
  const canManage = ['ADMIN', 'MANAGER'].includes(user?.role || '');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formSessionKey, setFormSessionKey] = useState(0);
  const [editingItem, setEditingItem] = useState<InventoryItemView | null>(
    null,
  );
  const [detailItem, setDetailItem] = useState<InventoryItemView | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [adjustmentItem, setAdjustmentItem] =
    useState<InventoryItemView | null>(null);
  const [isAdjustmentOpen, setIsAdjustmentOpen] = useState(false);

  const handleCloseFormModal = useCallback(() => {
    setFormModalOpen(false);
    setEditingItem(null);
  }, []);

  const {
    tableItemList,
    total,
    isLoading,
    refetch,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    activeFilter,
    setActiveFilter,
    stockStatusFilter,
    setStockStatusFilter,
    page,
    setPage,
    pageSize,
    setPageSize,
    resetFilters,
    createItem,
    isCreating,
    updateItem,
    isUpdating,
    deactivateItem,
    deactivateItemPending,
  } = useInventoryItems({
    onCreateSuccess: handleCloseFormModal,
    onUpdateSuccess: handleCloseFormModal,
  });

  const handleOpenCreate = useCallback(() => {
    setEditingItem(null);
    setFormSessionKey((k) => k + 1);
    setFormModalOpen(true);
  }, []);

  const handleOpenEdit = useCallback((item: InventoryItemView) => {
    setEditingItem(item);
    setFormSessionKey((k) => k + 1);
    setFormModalOpen(true);
  }, []);

  const handleUpdate = useCallback(
    (id: string, dto: UpdateItemDto) => {
      updateItem({ id, dto });
    },
    [updateItem],
  );

  const columns = useMemo<ColumnsType<InventoryItemView>>(
    () => [
      {
        title: 'Mã VT',
        dataIndex: 'code',
        key: 'code',
        width: 185,
        ellipsis: { showTitle: false },
        render: (code?: string) => <InventoryCodeCell code={code} strong />,
      },
      {
        title: 'Tên vật tư',
        dataIndex: 'name',
        key: 'name',
        width: 240,
        render: (name: string, record) => (
          <div>
            <Paragraph
              ellipsis={{ rows: 2, tooltip: name }}
              strong
              style={{ margin: 0, color: '#0f172a' }}
            >
              {name}
            </Paragraph>
            {record.category && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {record.category.name}
              </Text>
            )}
          </div>
        ),
      },
      {
        title: 'Danh mục',
        dataIndex: ['category', 'name'],
        key: 'categoryName',
        width: 160,
        render: (catName?: string) => (
          <Tag color="cyan" style={{ whiteSpace: 'nowrap' }}>
            {catName || 'Chưa phân loại'}
          </Tag>
        ),
      },
      {
        title: 'Loại sử dụng',
        key: 'materialType',
        dataIndex: 'materialType',
        width: 140,
        render: (value: keyof typeof materialTypeLabels) => (
          <Tag
            color={
              value === 'CONSUMABLE'
                ? 'green'
                : value === 'REUSABLE'
                  ? 'blue'
                  : 'warning'
            }
          >
            {materialTypeLabels[value] || 'Chưa phân loại'}
          </Tag>
        ),
      },
      {
        title: 'Đơn vị',
        dataIndex: 'unit',
        key: 'unit',
        width: 80,
        align: 'center',
        render: (unit: string) => (
          <Tag style={{ whiteSpace: 'nowrap' }}>{unit}</Tag>
        ),
      },
      {
        title: 'Tồn kho',
        dataIndex: 'currentStock',
        key: 'currentStock',
        width: 130,
        align: 'right',
        render: (stock: string, record) => (
          <div style={{ whiteSpace: 'nowrap' }}>
            <Text
              strong
              style={{
                fontSize: 14,
                color: record.isOutOfStock
                  ? '#b91c1c'
                  : record.isLowStock
                    ? '#d97706'
                    : '#15803d',
              }}
            >
              {formatInventoryQuantity(stock)}
            </Text>
            <div style={{ fontSize: 11, color: '#64748b' }}>
              Tối thiểu: {formatInventoryQuantity(record.minStockLevel)}
            </div>
          </div>
        ),
      },
      {
        title: 'Tình trạng tồn',
        key: 'stockStatus',
        width: 130,
        align: 'center',
        render: (_, record) => (
          <div style={{ whiteSpace: 'nowrap' }}>
            {record.isOutOfStock ? (
              <Tag color="error">Hết hàng</Tag>
            ) : record.isLowStock ? (
              <Tag color="warning" icon={<WarningOutlined />}>
                Sắp hết hàng
              </Tag>
            ) : (
              <Tag color="success">Còn hàng</Tag>
            )}
          </div>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'isActive',
        key: 'isActive',
        width: 130,
        align: 'center',
        render: (isActive: boolean) => (
          <div style={{ whiteSpace: 'nowrap' }}>
            {isActive ? (
              <Tag icon={<CheckCircleOutlined />} color="success">
                Hoạt động
              </Tag>
            ) : (
              <Tag icon={<CloseCircleOutlined />} color="default">
                Ngừng HĐ
              </Tag>
            )}
          </div>
        ),
      },
      {
        title: 'Thao tác',
        key: 'actions',
        width: 140,
        align: 'center',
        fixed: screens.xs ? false : 'right',
        render: (_, record) => (
          <Space size={4} style={{ whiteSpace: 'nowrap' }}>
            <Tooltip title="Xem chi tiết">
              <Button
                type="text"
                size="small"
                icon={<EyeOutlined />}
                onClick={() => {
                  setDetailItem(record);
                  setIsDetailOpen(true);
                }}
              />
            </Tooltip>

            {canManage && (
              <>
                <Tooltip title="Kiểm kê / Điều chỉnh tồn">
                  <Button
                    type="text"
                    size="small"
                    icon={<FormOutlined style={{ color: '#1b4d3e' }} />}
                    onClick={() => {
                      setAdjustmentItem(record);
                      setIsAdjustmentOpen(true);
                    }}
                  />
                </Tooltip>

                <Tooltip title="Chỉnh sửa vật tư">
                  <Button
                    type="text"
                    size="small"
                    icon={<EditOutlined style={{ color: '#0284c7' }} />}
                    onClick={() => handleOpenEdit(record)}
                  />
                </Tooltip>

                {record.isActive && (
                  <Popconfirm
                    title="Ngừng hoạt động vật tư?"
                    description="Vật tư này sẽ không thể dùng cho các phiếu nhập/xuất kho mới."
                    onConfirm={() => deactivateItem(record.id)}
                    okText="Ngừng hoạt động"
                    cancelText="Hủy"
                    okButtonProps={{
                      danger: true,
                      loading: deactivateItemPending,
                    }}
                  >
                    <Tooltip title="Ngừng hoạt động">
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<StopOutlined />}
                      />
                    </Tooltip>
                  </Popconfirm>
                )}
              </>
            )}
          </Space>
        ),
      },
    ],
    [canManage, deactivateItem, deactivateItemPending, handleOpenEdit, screens.xs],
  );

  return (
    <div>
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap size={10}>
            <DebouncedSearchInput
              placeholder="Tìm theo mã hoặc tên vật tư..."
              prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              style={{ width: 240 }}
              allowClear
            />

            <ResponsiveFilters
              activeCount={
                Number(!!categoryFilter) +
                Number(stockStatusFilter !== 'ALL') +
                Number(activeFilter !== 'all')
              }
              onReset={resetFilters}
            >
              <PaginatedSelect
                placeholder="Lọc theo Danh mục"
                value={categoryFilter}
                onChange={(val) => {
                  setCategoryFilter(val);
                  setPage(1);
                }}
                style={{ width: 190 }}
                allowClear
                lookupKey={['inventory', 'categories', 'active']}
                loadPage={(params, signal) =>
                  inventoryApi.getCategories(
                    { ...params, isActive: true },
                    signal,
                  )
                }
                loadSelected={inventoryApi.getCategoryById}
                formatOption={(category) =>
                  `${category.name} (${category.code})`
                }
              />

              <Select
                value={stockStatusFilter}
                onChange={(val) => {
                  setStockStatusFilter(val);
                  setPage(1);
                }}
                style={{ width: 170 }}
                options={[
                  { label: 'Tất cả mức tồn', value: 'ALL' },
                  { label: 'Còn hàng', value: 'IN_STOCK' },
                  { label: 'Sắp hết hàng', value: 'LOW_STOCK' },
                  { label: 'Đã hết hàng', value: 'OUT_OF_STOCK' },
                ]}
              />

              <Select
                value={activeFilter}
                onChange={(val) => {
                  setActiveFilter(val);
                  setPage(1);
                }}
                style={{ width: 150 }}
                options={[
                  { label: 'Tất cả trạng thái', value: 'all' },
                  { label: 'Đang hoạt động', value: 'active' },
                  { label: 'Ngừng hoạt động', value: 'inactive' },
                ]}
              />

              <Button icon={<ReloadOutlined />} onClick={() => refetch()}>
                Làm mới
              </Button>
            </ResponsiveFilters>
          </Space>

          {canManage && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleOpenCreate}
              style={{ backgroundColor: '#1b4d3e', borderColor: '#1b4d3e' }}
            >
              Thêm vật tư mới
            </Button>
          )}
        </Space>
      </Card>

      <Table<InventoryItemView>
        columns={columns}
        dataSource={tableItemList}
        rowKey="id"
        loading={isLoading}
        scroll={{ x: 1340 }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          onChange: (newPage, newPageSize) => {
            setPage(newPage);
            setPageSize(newPageSize);
          },
          showTotal: (totalCount) => `Tổng số: ${totalCount} vật tư`,
        }}
        bordered
      />

      <InventoryItemFormModal
        key={formSessionKey}
        open={formModalOpen}
        editingItem={editingItem}
        confirmLoading={isCreating || isUpdating}
        onCancel={handleCloseFormModal}
        onCreate={createItem}
        onUpdate={handleUpdate}
      />

      <ItemDetailModal
        open={isDetailOpen}
        item={detailItem}
        canManage={canManage}
        onClose={() => {
          setIsDetailOpen(false);
          setDetailItem(null);
        }}
        onAdjustStock={(item) => {
          setAdjustmentItem(item);
          setIsAdjustmentOpen(true);
        }}
      />

      <StockAdjustmentModal
        open={isAdjustmentOpen}
        item={adjustmentItem}
        onClose={() => {
          setIsAdjustmentOpen(false);
          setAdjustmentItem(null);
        }}
        onSuccess={() => {
          void refetch();
        }}
      />
    </div>
  );
};
