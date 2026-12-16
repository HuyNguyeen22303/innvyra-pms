import React, { useMemo, useState } from 'react';
import {
  App as AntdApp,
  Button,
  Checkbox,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Typography,
} from 'antd';
import {
  DeleteOutlined,
  FileDoneOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import {
  getInventoryErrorMessage,
  inventoryApi,
} from '../../../api/inventory.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import type {
  CreateReceiptDto,
  CreateReceiptItemDto,
  InventoryItemView,
} from '../../../types/inventory.types.ts';
import { inventoryQuantityInputProps } from '../../../utils/inventoryQuantity.ts';
import {
  supplierPaymentFromForm,
  type SupplierPaymentFormValues,
} from '../../../utils/supplierPayments.ts';
import { SupplierPaymentFields } from './SupplierSettlementPanel.tsx';

const { Text } = Typography;

interface ReceiptFormLineItem {
  key: string;
  itemId: string;
  item?: InventoryItemView;
  quantity: number;
  unitPrice: number;
  notes?: string;
}

interface CreateReceiptFormValues extends Partial<SupplierPaymentFormValues> {
  supplierId?: string | null;
  receiptDate?: Dayjs;
  receiptNumber?: string;
  notes?: string;
  payNow?: boolean;
}

export interface CreateStockReceiptModalProps {
  open: boolean;
  hotelDate?: string;
  onClose: () => void;
}

export const CreateStockReceiptModal: React.FC<CreateStockReceiptModalProps> =
  React.memo(({ open, hotelDate, onClose }) => {
    const { message: appMessage } = AntdApp.useApp();
    const queryClient = useQueryClient();

    const [createForm] = Form.useForm<CreateReceiptFormValues>();
    const payNow = Form.useWatch('payNow', createForm);
    const [receiptRequestKey] = useState(() => crypto.randomUUID());
    const [receiptLines, setReceiptLines] = useState<ReceiptFormLineItem[]>([
      { key: 'line-1', itemId: '', quantity: 1, unitPrice: 0, notes: '' },
    ]);

    const initialValues = useMemo<CreateReceiptFormValues>(
      () => ({
        receiptDate: hotelDate ? dayjs(hotelDate) : undefined,
        supplierMethod: 'CASH',
        supplierPaidAt: dayjs(),
        payNow: false,
      }),
      [hotelDate],
    );

    const createMutation = useMutation({
      mutationFn: (dto: CreateReceiptDto) => inventoryApi.createReceipt(dto),
      onSuccess: () => {
        appMessage.success(
          'Đã lập phiếu nhập kho và cập nhật tồn kho thành công!',
        );
        queryClient.invalidateQueries({
          predicate: (query) =>
            typeof query.queryKey[0] === 'string' &&
            /report|dashboard/.test(query.queryKey[0]),
        });
        createForm.resetFields();
        setReceiptLines([
          { key: 'line-1', itemId: '', quantity: 1, unitPrice: 0, notes: '' },
        ]);
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
        onClose();
      },
      onError: (err: unknown) => {
        appMessage.error(
          getInventoryErrorMessage(err, 'Không thể lập phiếu nhập kho.'),
        );
      },
    });

    const estimatedTotal = receiptLines.reduce((sum, line) => {
      const qty = Number(line.quantity) || 0;
      const price = Number(line.unitPrice) || 0;
      return sum + qty * price;
    }, 0);

    const handleItemSelect = (index: number, item: InventoryItemView) => {
      const itemId = item.id;
      const existingIndex = receiptLines.findIndex(
        (l, i) => i !== index && l.itemId === itemId,
      );
      if (existingIndex >= 0) {
        const currentLineQty = receiptLines[index]?.quantity || 1;
        const updated = [...receiptLines];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity:
            (Number(updated[existingIndex].quantity) || 0) + currentLineQty,
        };
        updated.splice(index, 1);
        setReceiptLines(updated);
        appMessage.info(
          `Vật tư "${item.name}" đã có trong phiếu, đã tự động gộp số lượng!`,
        );
        return;
      }

      const updated = [...receiptLines];
      updated[index] = { ...updated[index], itemId, item };
      setReceiptLines(updated);
    };

    const handleLineChange = <K extends keyof ReceiptFormLineItem>(
      index: number,
      field: K,
      value: ReceiptFormLineItem[K],
    ) => {
      const updated = [...receiptLines];
      updated[index] = { ...updated[index], [field]: value };
      setReceiptLines(updated);
    };

    const handleAddLine = () => {
      setReceiptLines([
        ...receiptLines,
        {
          key: `line-${Date.now()}-${Math.random()}`,
          itemId: '',
          quantity: 1,
          unitPrice: 0,
          notes: '',
        },
      ]);
    };

    const handleRemoveLine = (index: number) => {
      if (receiptLines.length === 1) {
        appMessage.warning('Phiếu nhập kho phải có ít nhất 1 mặt hàng.');
        return;
      }
      const updated = [...receiptLines];
      updated.splice(index, 1);
      setReceiptLines(updated);
    };

    const handleCreateSubmit = async () => {
      try {
        const values = await createForm.validateFields();

        if (receiptLines.length === 0) {
          appMessage.error('Vui lòng thêm ít nhất một mặt hàng nhập kho');
          return;
        }

        for (let i = 0; i < receiptLines.length; i++) {
          const line = receiptLines[i];
          if (!line.itemId) {
            appMessage.error(`Dòng ${i + 1}: Vui lòng chọn mặt hàng vật tư`);
            return;
          }
          if (!line.quantity || Number(line.quantity) <= 0) {
            appMessage.error(`Dòng ${i + 1}: Số lượng nhập phải lớn hơn 0`);
            return;
          }
        }

        const aggregated = new Map<
          string,
          { quantity: number; unitPrice: number; notes?: string }
        >();
        for (const line of receiptLines) {
          const existing = aggregated.get(line.itemId);
          if (existing) {
            existing.quantity += Number(line.quantity);
            if (line.notes) {
              existing.notes = existing.notes
                ? `${existing.notes}; ${line.notes}`
                : line.notes;
            }
          } else {
            aggregated.set(line.itemId, {
              quantity: Number(line.quantity),
              unitPrice: Number(line.unitPrice) || 0,
              notes: line.notes?.trim() || undefined,
            });
          }
        }

        const itemsDto: CreateReceiptItemDto[] = Array.from(
          aggregated.entries(),
        ).map(([itemId, val]) => ({
          itemId,
          quantity: val.quantity.toFixed(2),
          unitPrice: val.unitPrice.toFixed(2),
          notes: val.notes || null,
        }));

        const dto: CreateReceiptDto = {
          receiptNumber:
            values.receiptNumber?.trim() || `NHAP-${receiptRequestKey}`,
          ...(values.payNow
            ? {
                initialPayment: supplierPaymentFromForm(
                  values as SupplierPaymentFormValues,
                  receiptRequestKey,
                ),
              }
            : {}),
          supplierId: values.supplierId || null,
          receiptDate: values.receiptDate
            ? values.receiptDate.format('YYYY-MM-DD')
            : undefined,
          notes: values.notes?.trim() || null,
          items: itemsDto,
        };

        createMutation.mutate(dto);
      } catch {
        // validation error
      }
    };

    return (
      <Modal
        title={
          <Space>
            <FileDoneOutlined style={{ color: '#1b4d3e' }} />
            <span>Lập Phiếu Nhập Kho Vật Tư</span>
          </Space>
        }
        open={open}
        onCancel={onClose}
        onOk={handleCreateSubmit}
        okText="Hoàn tất nhập kho"
        cancelText="Hủy bỏ"
        confirmLoading={createMutation.isPending}
        destroyOnHidden
        width={860}
      >
        <Form
          form={createForm}
          layout="vertical"
          style={{ marginTop: 12 }}
          initialValues={initialValues}
        >
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="supplierId"
                label="Nhà cung cấp (Tùy chọn)"
                extra="Để trống nếu là nguồn nhập khác hoặc mua lẻ trực tiếp"
              >
                <PaginatedSelect
                  placeholder="Chọn nhà cung cấp"
                  allowClear
                  lookupKey={['inventory', 'suppliers', 'active']}
                  loadPage={(params, signal) =>
                    inventoryApi.getSuppliers(
                      { ...params, isActive: true },
                      signal,
                    )
                  }
                  loadSelected={inventoryApi.getSupplierById}
                  formatOption={(supplier) =>
                    `${supplier.name} (${supplier.code})`
                  }
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={6}>
              <Form.Item
                name="receiptDate"
                label="Ngày nhập kho"
                rules={[{ required: true, message: 'Chọn ngày nhập' }]}
              >
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>

            <Col xs={24} sm={6}>
              <Form.Item
                name="receiptNumber"
                label="Số phiếu nhập"
                extra="Tự sinh nếu để trống"
              >
                <Input placeholder="Ví dụ: PNK-20261019-01" maxLength={50} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label="Ghi chú chung">
            <Input
              placeholder="Số hóa đơn VAT, đơn vị giao hàng, biên bản bàn giao..."
              maxLength={500}
            />
          </Form.Item>

          <Divider style={{ margin: '12px 0 16px 0' }} />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <Text strong style={{ fontSize: 14 }}>
              Danh sách vật tư nhập kho ({receiptLines.length} mặt hàng)
            </Text>
            <Button
              type="dashed"
              size="small"
              icon={<PlusOutlined />}
              onClick={handleAddLine}
            >
              Thêm dòng
            </Button>
          </div>

          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: '12px',
              backgroundColor: '#f8fafc',
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {receiptLines.map((line, idx) => {
              const selectedItem = line.item;
              const lineTotal =
                (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0);

              return (
                <Row
                  key={line.key}
                  gutter={8}
                  align="middle"
                  style={{
                    marginBottom: idx < receiptLines.length - 1 ? 10 : 0,
                    paddingBottom: idx < receiptLines.length - 1 ? 10 : 0,
                    borderBottom:
                      idx < receiptLines.length - 1
                        ? '1px dashed #e2e8f0'
                        : 'none',
                  }}
                >
                  <Col xs={24} sm={8}>
                    <PaginatedSelect<InventoryItemView>
                      placeholder="Chọn vật tư..."
                      value={line.itemId || undefined}
                      onChange={(_id, item) => {
                        if (item) handleItemSelect(idx, item);
                      }}
                      style={{ width: '100%' }}
                      lookupKey={['inventory', 'items', 'active']}
                      loadPage={(params, signal) =>
                        inventoryApi.getItems(
                          { ...params, isActive: true },
                          signal,
                        )
                      }
                      formatOption={(item) =>
                        `${item.name} (${item.code}) [${item.unit}]`
                      }
                    />
                  </Col>

                  <Col xs={12} sm={4}>
                    <Space.Compact style={{ width: '100%' }}>
                      <InputNumber
                        min={0.01}
                        step={1}
                        precision={2}
                        {...inventoryQuantityInputProps}
                        placeholder="Số lượng"
                        value={line.quantity}
                        onChange={(val) =>
                          handleLineChange(
                            idx,
                            'quantity',
                            val !== null ? Number(val) : 0,
                          )
                        }
                        style={{ width: '100%' }}
                      />
                      <Button
                        style={{
                          pointerEvents: 'none',
                          background: '#fafafa',
                          color: '#64748b',
                        }}
                      >
                        {selectedItem?.unit || 'ĐVT'}
                      </Button>
                    </Space.Compact>
                  </Col>

                  <Col xs={12} sm={4}>
                    <InputNumber
                      min={0}
                      step={1000}
                      placeholder="Đơn giá"
                      value={line.unitPrice}
                      onChange={(val) =>
                        handleLineChange(
                          idx,
                          'unitPrice',
                          val !== null ? Number(val) : 0,
                        )
                      }
                      formatter={(value) =>
                        `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
                      }
                      style={{ width: '100%' }}
                    />
                  </Col>

                  <Col xs={18} sm={4}>
                    <div style={{ textAlign: 'right', paddingRight: 4 }}>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Thành tiền:
                      </Text>
                      <br />
                      <Text strong style={{ color: '#1b4d3e' }}>
                        {lineTotal.toLocaleString('vi-VN')} đ
                      </Text>
                    </div>
                  </Col>

                  <Col xs={4} sm={3}>
                    <Input
                      placeholder="Ghi chú dòng"
                      value={line.notes}
                      onChange={(e) =>
                        handleLineChange(idx, 'notes', e.target.value)
                      }
                    />
                  </Col>

                  <Col xs={2} sm={1} style={{ textAlign: 'center' }}>
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      size="small"
                      onClick={() => handleRemoveLine(idx)}
                    />
                  </Col>
                </Row>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 12,
              padding: '12px 16px',
              backgroundColor: '#e6f4ea',
              borderRadius: 8,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <Text type="secondary">Tổng giá trị phiếu nhập (ước tính):</Text>
            </div>
            <div>
              <Text strong style={{ fontSize: 18, color: '#1b4d3e' }}>
                {estimatedTotal.toLocaleString('vi-VN')} VNĐ
              </Text>
            </div>
          </div>
          <Form.Item name="payNow" valuePropName="checked">
            <Checkbox>Thanh toán ngay cho nhà cung cấp</Checkbox>
          </Form.Item>
          {payNow && <SupplierPaymentFields maxAmount={estimatedTotal} />}
        </Form>
      </Modal>
    );
  });
