import React, { useMemo } from 'react';
import { Form, Input, InputNumber, Modal, Select, Space } from 'antd';
import { EditOutlined, InboxOutlined } from '@ant-design/icons';
import { inventoryApi } from '../../../api/inventory.api.ts';
import {
  materialTypeLabels,
  type MaterialType,
} from '../../../api/supplies.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import type {
  CreateItemDto,
  InventoryItemView,
  UpdateItemDto,
} from '../../../types/inventory.types.ts';
import { inventoryQuantityInputProps } from '../../../utils/inventoryQuantity.ts';

interface InventoryItemFormValues {
  code: string;
  name: string;
  categoryId: string;
  unit: string;
  materialType: MaterialType;
  minStockLevel: number;
  description?: string | null;
}

const MATERIAL_TYPE_OPTIONS = Object.entries(materialTypeLabels).map(
  ([value, label]) => ({ value, label }),
);

export interface InventoryItemFormModalProps {
  open: boolean;
  editingItem: InventoryItemView | null;
  confirmLoading: boolean;
  onCancel: () => void;
  onCreate: (dto: CreateItemDto) => void;
  onUpdate: (id: string, dto: UpdateItemDto) => void;
}

export const InventoryItemFormModal: React.FC<InventoryItemFormModalProps> =
  React.memo(
    ({ open, editingItem, confirmLoading, onCancel, onCreate, onUpdate }) => {
      const [form] = Form.useForm<InventoryItemFormValues>();
      const isEdit = Boolean(editingItem);

      const initialValues = useMemo<Partial<InventoryItemFormValues>>(
        () =>
          editingItem
            ? {
                code: editingItem.code,
                name: editingItem.name,
                categoryId: editingItem.categoryId,
                unit: editingItem.unit,
                materialType: editingItem.materialType,
                minStockLevel: parseFloat(editingItem.minStockLevel) || 0,
                description: editingItem.description,
              }
            : { minStockLevel: 0 },
        [editingItem],
      );

      const handleOk = async () => {
        try {
          const values = await form.validateFields();
          const baseDto = {
            code: values.code.trim().toUpperCase(),
            name: values.name.trim(),
            categoryId: values.categoryId,
            unit: values.unit.trim(),
            materialType: values.materialType,
            minStockLevel: Number(values.minStockLevel ?? 0).toFixed(2),
          };
          if (editingItem) {
            onUpdate(editingItem.id, {
              ...baseDto,
              description:
                values.description !== undefined
                  ? values.description?.trim() || null
                  : undefined,
            });
          } else {
            onCreate({
              ...baseDto,
              description: values.description?.trim() || null,
            });
          }
        } catch {
          // AntD Form displays validation errors inline
        }
      };

      return (
        <Modal
          title={
            <Space>
              {isEdit ? (
                <EditOutlined style={{ color: '#1b4d3e' }} />
              ) : (
                <InboxOutlined style={{ color: '#1b4d3e' }} />
              )}
              <span>
                {isEdit
                  ? `Chỉnh sửa Vật Tư: ${editingItem?.name}`
                  : 'Thêm Mặt Hàng Vật Tư Mới'}
              </span>
            </Space>
          }
          open={open}
          onCancel={onCancel}
          onOk={handleOk}
          okText={isEdit ? 'Lưu thay đổi' : 'Tạo vật tư'}
          cancelText="Hủy bỏ"
          confirmLoading={confirmLoading}
          destroyOnHidden
          width={580}
        >
          <Form
            form={form}
            layout="vertical"
            style={{ marginTop: 12 }}
            initialValues={initialValues}
          >
            <Space style={{ display: 'flex', width: '100%' }} size={12}>
              <Form.Item
                name="code"
                label="Mã vật tư"
                style={{ flex: 1 }}
                rules={[
                  { required: true, message: 'Vui lòng nhập mã vật tư' },
                  { max: 50, message: 'Mã không được vượt quá 50 ký tự' },
                ]}
                extra={
                  isEdit ? undefined : 'Ví dụ: LINEN-TOWEL-01, AMEN-SOAP'
                }
              >
                <Input
                  placeholder={
                    isEdit ? 'Mã vật tư...' : 'Nhập mã định danh...'
                  }
                />
              </Form.Item>

              <Form.Item
                name="unit"
                label="Đơn vị tính"
                style={{ flex: 1 }}
                rules={[
                  { required: true, message: 'Vui lòng nhập đơn vị tính' },
                  { max: 30, message: 'ĐVT tối đa 30 ký tự' },
                ]}
                extra={isEdit ? undefined : 'Cái, Bộ, Chai, Thùng, Hộp, Kg...'}
              >
                <Input
                  placeholder={isEdit ? 'Đơn vị tính...' : 'Ví dụ: Cái'}
                />
              </Form.Item>
            </Space>

            <Form.Item
              name="materialType"
              label="Loại sử dụng"
              rules={[
                { required: true, message: 'Chọn loại sử dụng vật tư' },
              ]}
              extra="Chỉ vật tư tiêu hao được sử dụng trong định mức dọn phòng."
            >
              <Select options={MATERIAL_TYPE_OPTIONS} />
            </Form.Item>

            <Form.Item
              name="name"
              label="Tên vật tư"
              rules={[
                { required: true, message: 'Vui lòng nhập tên vật tư' },
                { max: 191, message: 'Tên không được vượt quá 191 ký tự' },
              ]}
            >
              <Input
                placeholder={
                  isEdit
                    ? 'Tên vật tư...'
                    : 'Ví dụ: Khăn tắm cotton trắng 70x140cm'
                }
              />
            </Form.Item>

            <Space style={{ display: 'flex', width: '100%' }} size={12}>
              <Form.Item
                name="categoryId"
                label={isEdit ? 'Danh mục' : 'Danh mục phân loại'}
                style={{ flex: 1 }}
                rules={[
                  { required: true, message: 'Vui lòng chọn danh mục' },
                ]}
              >
                <PaginatedSelect
                  placeholder={isEdit ? 'Chọn danh mục' : 'Chọn nhóm danh mục'}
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
              </Form.Item>

              <Form.Item
                name="minStockLevel"
                label="Định mức tồn tối thiểu"
                style={{ flex: 1 }}
                rules={[
                  { required: true, message: 'Vui lòng nhập định mức tồn' },
                ]}
                extra={
                  isEdit ? undefined : 'Cảnh báo khi tồn kho <= mức này'
                }
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  precision={2}
                  {...inventoryQuantityInputProps}
                  placeholder={isEdit ? undefined : '0'}
                />
              </Form.Item>
            </Space>

            <Form.Item
              name="description"
              label={isEdit ? 'Mô tả' : 'Mô tả / Thông số kỹ thuật'}
            >
              <Input.TextArea
                rows={3}
                placeholder={
                  isEdit
                    ? undefined
                    : 'Quy cách đóng gói, xuất xứ, vị trí kệ lưu kho, v.v.'
                }
                maxLength={5000}
                showCount
              />
            </Form.Item>

            {!isEdit && (
              <div
                style={{
                  padding: '10px 12px',
                  backgroundColor: '#f1f5f9',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#475569',
                }}
              >
                💡 <strong>Quy định nghiệp vụ tồn kho:</strong> Vật tư tạo mới
                có số lượng tồn ban đầu là <strong>0</strong>. Để bổ sung tồn
                kho thực tế, vui lòng lập <strong>Phiếu nhập kho</strong> hoặc
                sử dụng chức năng <strong>Kiểm kê tồn kho</strong> sau khi tạo.
              </div>
            )}
          </Form>
        </Modal>
      );
    },
  );
