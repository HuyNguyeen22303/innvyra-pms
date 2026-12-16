import { ResponsiveTable as Table } from '../../../components/responsive/ResponsiveTable.tsx';
import { ResponsiveFilters } from '../../../components/responsive/ResponsiveFilters.tsx';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import { materialTypeLabels } from '../../../api/supplies.api.ts';
import React, { useState, useMemo, useCallback, useDeferredValue } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  Button,
  Space,
  Tag,
  Input,
  Select,
  Modal,
  Form,
  InputNumber,
  App as AntdApp,
  Popconfirm,
  Typography,
  Card,
  Tooltip,
  Grid,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  PlusOutlined,
  EditOutlined,
  StopOutlined,
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  InboxOutlined,
  FormOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  inventoryApi,
  getInventoryErrorMessage,
} from "../../../api/inventory.api.ts";
import { useAuthStore } from "../../../store/authStore.ts";
import type {
  InventoryItemView,
  CreateItemDto,
  UpdateItemDto,
  StockStatusFilter,
} from "../../../types/inventory.types.ts";
import { ItemDetailModal } from "./ItemDetailModal.tsx";
import { StockAdjustmentModal } from "./StockAdjustmentModal.tsx";
import { InventoryCodeCell } from "./InventoryCodeCell.tsx";
import { DebouncedSearchInput } from "../../../components/DebouncedSearchInput.tsx";
import {
  formatInventoryQuantity,
  inventoryQuantityInputProps,
} from "../../../utils/inventoryQuantity.ts";

const { Text, Paragraph } = Typography;

export const InventoryItemsTab: React.FC = () => {
  const { message: appMessage } = AntdApp.useApp();
  const screens = Grid.useBreakpoint();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const canManage = ["ADMIN", "MANAGER"].includes(user?.role || "");

  // Filter States
  const [search, setSearch] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(
    undefined,
  );
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [stockStatusFilter, setStockStatusFilter] =
    useState<StockStatusFilter>("ALL");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemView | null>(
    null,
  );

  // Detail & Adjustment Modal States
  const [detailItem, setDetailItem] = useState<InventoryItemView | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [adjustmentItem, setAdjustmentItem] =
    useState<InventoryItemView | null>(null);
  const [isAdjustmentOpen, setIsAdjustmentOpen] = useState(false);

  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();

  // Query Categories for filter and form selection
  // Query Items
  const {
    data: itemsRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "inventory",
      "items",
      page,
      pageSize,
      search,
      categoryFilter,
      activeFilter,
      stockStatusFilter,
    ],
    queryFn: () =>
      inventoryApi.getItems({
        page,
        limit: pageSize,
        search: search.trim() || undefined,
        categoryId: categoryFilter || undefined,
        isActive:
          activeFilter === "all" ? undefined : activeFilter === "active",
        stockStatus: stockStatusFilter,
      }),
    // Keep the current page while the next search request is in flight so the
    // table never blanks out and remounts its rows mid-typing.
    placeholderData: keepPreviousData,
  });

  const itemList = itemsRes?.data?.items || [];
  const total = itemsRes?.data?.pagination?.total || 0;

  // Defer the grid payload so a keydown arriving mid-render can interrupt it.
  const deferredItemList = useDeferredValue(itemList);
  const tableItemList = deferredItemList.length > 0 ? deferredItemList : itemList;

  // Mutations
  const createMutation = useMutation({
    mutationFn: (dto: CreateItemDto) => inventoryApi.createItem(dto),
    onSuccess: () => {
      appMessage.success("Đã thêm mặt hàng vật tư mới thành công!");
      setIsCreateModalOpen(false);
      createForm.resetFields();
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err: any) => {
      appMessage.error(getInventoryErrorMessage(err, "Không thể tạo vật tư mới."));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdateItemDto }) =>
      inventoryApi.updateItem(id, dto),
    onSuccess: () => {
      appMessage.success("Đã cập nhật thông tin vật tư thành công!");
      setIsEditModalOpen(false);
      setEditingItem(null);
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err: any) => {
      appMessage.error(
        getInventoryErrorMessage(err, "Không thể cập nhật vật tư."),
      );
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => inventoryApi.deactivateItem(id),
    onSuccess: () => {
      appMessage.success("Đã ngừng hoạt động vật tư thành công!");
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err: any) => {
      appMessage.error(
        getInventoryErrorMessage(err, "Không thể ngừng hoạt động vật tư."),
      );
    },
  });
  // Stable handles: the mutation observer object changes identity on every
  // render, which would invalidate memoized table columns.
  const { mutate: deactivateItem, isPending: deactivateItemPending } = deactivateMutation;


  const handleOpenEdit = useCallback((item: InventoryItemView) => {
    // Populate before opening so the modal renders filled in a single pass.
    editForm.setFieldsValue({
      code: item.code,
      name: item.name,
      categoryId: item.categoryId,
      unit: item.unit,
      materialType: item.materialType,
      minStockLevel: parseFloat(item.minStockLevel) || 0,
      description: item.description,
    });
    setEditingItem(item);
    setIsEditModalOpen(true);
  }, [editForm]);


  const handleCreateSubmit = async () => {
    try {
      const values = await createForm.validateFields();
      createMutation.mutate({
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        categoryId: values.categoryId,
        unit: values.unit.trim(),
        materialType: values.materialType,
        minStockLevel: Number(values.minStockLevel ?? 0).toFixed(2),
        description: values.description?.trim() || null,
      });
    } catch {
      // validation error
    }
  };

  const handleEditSubmit = async () => {
    try {
      const values = await editForm.validateFields();
      if (!editingItem) return;
      updateMutation.mutate({
        id: editingItem.id,
        dto: {
          code: values.code.trim().toUpperCase(),
          name: values.name.trim(),
          categoryId: values.categoryId,
          unit: values.unit.trim(),
        materialType: values.materialType,
          minStockLevel: Number(values.minStockLevel ?? 0).toFixed(2),
          description:
            values.description !== undefined
              ? values.description?.trim() || null
              : undefined,
        },
      });
    } catch {
      // validation error
    }
  };

  const columns = useMemo<ColumnsType<InventoryItemView>>(() => [
    {
      title: "Mã VT",
      dataIndex: "code",
      key: "code",
      width: 185,
      ellipsis: { showTitle: false },
      render: (code?: string) => <InventoryCodeCell code={code} strong />,
    },
    {
      title: "Tên vật tư",
      dataIndex: "name",
      key: "name",
      width: 240,
      render: (name, record) => (
        <div>
          <Paragraph
            ellipsis={{ rows: 2, tooltip: name }}
            strong
            style={{ margin: 0, color: "#0f172a" }}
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
      title: "Danh mục",
      dataIndex: ["category", "name"],
      key: "categoryName",
      width: 160,
      render: (catName) => (
        <Tag color="cyan" style={{ whiteSpace: "nowrap" }}>
          {catName || "Chưa phân loại"}
        </Tag>
      ),
    },
    {
      title: "Loại sử dụng", key:"materialType", dataIndex:"materialType", width:140, render:(value: keyof typeof materialTypeLabels)=><Tag color={value==='CONSUMABLE'?'green':value==='REUSABLE'?'blue':'warning'}>{materialTypeLabels[value]||'Chưa phân loại'}</Tag>,
    },
    {
      title: "Đơn vị",
      dataIndex: "unit",
      key: "unit",
      width: 80,
      align: "center",
      render: (unit) => <Tag style={{ whiteSpace: "nowrap" }}>{unit}</Tag>,
    },
    {
      title: "Tồn kho",
      dataIndex: "currentStock",
      key: "currentStock",
      width: 130,
      align: "right",
      render: (stock, record) => (
        <div style={{ whiteSpace: "nowrap" }}>
          <Text
            strong
            style={{
              fontSize: 14,
              color: record.isOutOfStock
                ? "#b91c1c"
                : record.isLowStock
                  ? "#d97706"
                  : "#15803d",
            }}
          >
            {formatInventoryQuantity(stock)}
          </Text>
          <div style={{ fontSize: 11, color: "#64748b" }}>
            Tối thiểu: {formatInventoryQuantity(record.minStockLevel)}
          </div>
        </div>
      ),
    },
    {
      title: "Tình trạng tồn",
      key: "stockStatus",
      width: 130,
      align: "center",
      render: (_, record) => (
        <div style={{ whiteSpace: "nowrap" }}>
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
      title: "Trạng thái",
      dataIndex: "isActive",
      key: "isActive",
      width: 130,
      align: "center",
      render: (isActive) => (
        <div style={{ whiteSpace: "nowrap" }}>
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
      title: "Thao tác",
      key: "actions",
      width: 140,
      align: "center",
      fixed: screens.xs ? false : "right",
      render: (_, record) => (
        <Space size={4} style={{ whiteSpace: "nowrap" }}>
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
                  icon={<FormOutlined style={{ color: "#1b4d3e" }} />}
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
                  icon={<EditOutlined style={{ color: "#0284c7" }} />}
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
  ], [canManage, deactivateItem, deactivateItemPending, handleOpenEdit, screens]);

  return (
    <div>
      {/* Filter and Action bar */}
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Space wrap style={{ width: "100%", justifyContent: "space-between" }}>
          <Space wrap size={10}>
            <DebouncedSearchInput
              placeholder="Tìm theo mã hoặc tên vật tư..."
              prefix={<SearchOutlined style={{ color: "#94a3b8" }} />}
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              style={{ width: 240 }}
              allowClear
            />

            <ResponsiveFilters activeCount={Number(!!categoryFilter) + Number(stockStatusFilter !== 'ALL') + Number(activeFilter !== 'all')} onReset={() => { setCategoryFilter(undefined); setStockStatusFilter('ALL'); setActiveFilter('all'); setPage(1); }}>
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
              loadPage={(params, signal) => inventoryApi.getCategories({ ...params, isActive: true }, signal)}
              loadSelected={inventoryApi.getCategoryById}
              formatOption={(category) => `${category.name} (${category.code})`}
            />

            <Select
              value={stockStatusFilter}
              onChange={(val) => {
                setStockStatusFilter(val);
                setPage(1);
              }}
              style={{ width: 170 }}
              options={[
                { label: "Tất cả mức tồn", value: "ALL" },
                { label: "Còn hàng", value: "IN_STOCK" },
                { label: "Sắp hết hàng", value: "LOW_STOCK" },
                { label: "Đã hết hàng", value: "OUT_OF_STOCK" },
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
                { label: "Tất cả trạng thái", value: "all" },
                { label: "Đang hoạt động", value: "active" },
                { label: "Ngừng hoạt động", value: "inactive" },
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
              onClick={() => {
                createForm.resetFields();
                setIsCreateModalOpen(true);
              }}
              style={{ backgroundColor: "#1b4d3e", borderColor: "#1b4d3e" }}
            >
              Thêm vật tư mới
            </Button>
          )}
        </Space>
      </Card>

      {/* Items Table */}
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
          pageSizeOptions: ["10", "20", "50", "100"],
          onChange: (newPage, newPageSize) => {
            setPage(newPage);
            setPageSize(newPageSize);
          },
          showTotal: (totalCount) => `Tổng số: ${totalCount} vật tư`,
        }}
        bordered
      />

      {/* Create Modal */}
      <Modal
        title={
          <Space>
            <InboxOutlined style={{ color: "#1b4d3e" }} />
            <span>Thêm Mặt Hàng Vật Tư Mới</span>
          </Space>
        }
        open={isCreateModalOpen}
        onCancel={() => setIsCreateModalOpen(false)}
        onOk={handleCreateSubmit}
        okText="Tạo vật tư"
        cancelText="Hủy bỏ"
        confirmLoading={createMutation.isPending}
        forceRender
        width={580}
      >
        <Form
          form={createForm}
          layout="vertical"
          style={{ marginTop: 12 }}
          initialValues={{ minStockLevel: 0 }}
        >
          <Space style={{ display: "flex", width: "100%" }} size={12}>
            <Form.Item
              name="code"
              label="Mã vật tư"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập mã vật tư" },
                { max: 50, message: "Mã không được vượt quá 50 ký tự" },
              ]}
              extra="Ví dụ: LINEN-TOWEL-01, AMEN-SOAP"
            >
              <Input placeholder="Nhập mã định danh..." />
            </Form.Item>

            <Form.Item
              name="unit"
              label="Đơn vị tính"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập đơn vị tính" },
                { max: 30, message: "ĐVT tối đa 30 ký tự" },
              ]}
              extra="Cái, Bộ, Chai, Thùng, Hộp, Kg..."
            >
              <Input placeholder="Ví dụ: Cái" />
            </Form.Item>
          </Space>

          <Form.Item name="materialType" label="Loại sử dụng" rules={[{required:true,message:'Chọn loại sử dụng vật tư'}]} extra="Chỉ vật tư tiêu hao được sử dụng trong định mức dọn phòng."><Select options={Object.entries(materialTypeLabels).map(([value,label])=>({value,label}))}/></Form.Item>

          <Form.Item
            name="name"
            label="Tên vật tư"
            rules={[
              { required: true, message: "Vui lòng nhập tên vật tư" },
              { max: 191, message: "Tên không được vượt quá 191 ký tự" },
            ]}
          >
            <Input placeholder="Ví dụ: Khăn tắm cotton trắng 70x140cm" />
          </Form.Item>

          <Space style={{ display: "flex", width: "100%" }} size={12}>
            <Form.Item
              name="categoryId"
              label="Danh mục phân loại"
              style={{ flex: 1 }}
              rules={[{ required: true, message: "Vui lòng chọn danh mục" }]}
            >
              <PaginatedSelect
                placeholder="Chọn nhóm danh mục"
                lookupKey={['inventory', 'categories', 'active']}
                loadPage={(params, signal) => inventoryApi.getCategories({ ...params, isActive: true }, signal)}
                loadSelected={inventoryApi.getCategoryById}
                formatOption={(category) => `${category.name} (${category.code})`}
              />
            </Form.Item>

            <Form.Item
              name="minStockLevel"
              label="Định mức tồn tối thiểu"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập định mức tồn" },
              ]}
              extra="Cảnh báo khi tồn kho <= mức này"
            >
              <InputNumber
                style={{ width: "100%" }}
                min={0}
                precision={2}
                {...inventoryQuantityInputProps}
                placeholder="0"
              />
            </Form.Item>
          </Space>

          <Form.Item name="description" label="Mô tả / Thông số kỹ thuật">
            <Input.TextArea
              rows={3}
              placeholder="Quy cách đóng gói, xuất xứ, vị trí kệ lưu kho, v.v."
              maxLength={5000}
              showCount
            />
          </Form.Item>

          <div
            style={{
              padding: "10px 12px",
              backgroundColor: "#f1f5f9",
              borderRadius: 6,
              fontSize: 12,
              color: "#475569",
            }}
          >
            💡 <strong>Quy định nghiệp vụ tồn kho:</strong> Vật tư tạo mới có số
            lượng tồn ban đầu là <strong>0</strong>. Để bổ sung tồn kho thực
            tế, vui lòng lập <strong>Phiếu nhập kho</strong> hoặc sử dụng chức
            năng <strong>Kiểm kê tồn kho</strong> sau khi tạo.
          </div>
        </Form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        title={
          <Space>
            <EditOutlined style={{ color: "#1b4d3e" }} />
            <span>Chỉnh sửa Vật Tư: {editingItem?.name}</span>
          </Space>
        }
        open={isEditModalOpen}
        onCancel={() => {
          setIsEditModalOpen(false);
          setEditingItem(null);
        }}
        onOk={handleEditSubmit}
        okText="Lưu thay đổi"
        cancelText="Hủy bỏ"
        confirmLoading={updateMutation.isPending}
        forceRender
        width={580}
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 12 }}>
          <Space style={{ display: "flex", width: "100%" }} size={12}>
            <Form.Item
              name="code"
              label="Mã vật tư"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập mã vật tư" },
                { max: 50, message: "Mã không được vượt quá 50 ký tự" },
              ]}
            >
              <Input placeholder="Mã vật tư..." />
            </Form.Item>

            <Form.Item
              name="unit"
              label="Đơn vị tính"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập đơn vị tính" },
                { max: 30, message: "ĐVT tối đa 30 ký tự" },
              ]}
            >
              <Input placeholder="Đơn vị tính..." />
            </Form.Item>
          </Space>

          <Form.Item name="materialType" label="Loại sử dụng" rules={[{required:true,message:'Chọn loại sử dụng vật tư'}]} extra="Chỉ vật tư tiêu hao được sử dụng trong định mức dọn phòng."><Select options={Object.entries(materialTypeLabels).map(([value,label])=>({value,label}))}/></Form.Item>

          <Form.Item
            name="name"
            label="Tên vật tư"
            rules={[
              { required: true, message: "Vui lòng nhập tên vật tư" },
              { max: 191, message: "Tên không được vượt quá 191 ký tự" },
            ]}
          >
            <Input placeholder="Tên vật tư..." />
          </Form.Item>

          <Space style={{ display: "flex", width: "100%" }} size={12}>
            <Form.Item
              name="categoryId"
              label="Danh mục"
              style={{ flex: 1 }}
              rules={[{ required: true, message: "Vui lòng chọn danh mục" }]}
            >
              <PaginatedSelect
                placeholder="Chọn danh mục"
                lookupKey={['inventory', 'categories', 'active']}
                loadPage={(params, signal) => inventoryApi.getCategories({ ...params, isActive: true }, signal)}
                loadSelected={inventoryApi.getCategoryById}
                formatOption={(category) => `${category.name} (${category.code})`}
              />
            </Form.Item>

            <Form.Item
              name="minStockLevel"
              label="Định mức tồn tối thiểu"
              style={{ flex: 1 }}
              rules={[
                { required: true, message: "Vui lòng nhập định mức tồn" },
              ]}
            >
              <InputNumber
                style={{ width: "100%" }}
                min={0}
                precision={2}
                {...inventoryQuantityInputProps}
              />
            </Form.Item>
          </Space>

          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} maxLength={5000} showCount />
          </Form.Item>
        </Form>
      </Modal>

      {/* Item Detail Modal */}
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

      {/* Stock Adjustment Modal */}
      <StockAdjustmentModal
        open={isAdjustmentOpen}
        item={adjustmentItem}
        onClose={() => {
          setIsAdjustmentOpen(false);
          setAdjustmentItem(null);
        }}
        onSuccess={() => {
          refetch();
        }}
      />
    </div>
  );
};
