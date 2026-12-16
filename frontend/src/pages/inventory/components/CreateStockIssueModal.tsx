import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Button,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Typography,
} from 'antd';
import {
  DeleteOutlined,
  ExportOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { isAxiosError } from 'axios';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { createIdempotencyKey } from '../../../api/billing.api.ts';
import {
  getInventoryErrorMessage,
  inventoryApi,
} from '../../../api/inventory.api.ts';
import type {
  CreateIssueDto,
  CreateIssueItemDto,
  InventoryItemView,
} from '../../../types/inventory.types.ts';
import {
  formatInventoryQuantity,
  inventoryQuantityInputProps,
} from '../../../utils/inventoryQuantity.ts';

const { Text } = Typography;

interface IssueFormLineItem {
  key: string;
  itemId: string;
  quantity: number;
  notes?: string;
}

interface CreateIssueFormValues {
  department: string;
  issueDate?: Dayjs;
  issueNumber?: string;
  purpose?: string;
  notes?: string;
}

const COMMON_DEPARTMENTS = [
  'Housekeeping - Buồng phòng',
  'Maintenance / Technician - Kỹ thuật bảo trì',
  'Front Desk - Lễ tân',
  'F&B - Ẩm thực & Nhà hàng',
  'Laundry - Giặt là',
  'Security - An ninh',
  'Administration - Hành chính nhân sự',
];

const DEPARTMENT_OPTIONS = COMMON_DEPARTMENTS.map((dept) => ({
  label: dept,
  value: dept,
}));

export interface CreateStockIssueModalProps {
  open: boolean;
  canCreate: boolean;
  hotelDate?: string;
  onClose: () => void;
}

export const CreateStockIssueModal: React.FC<CreateStockIssueModalProps> =
  React.memo(({ open, canCreate, hotelDate, onClose }) => {
    const { message: appMessage } = AntdApp.useApp();
    const queryClient = useQueryClient();

    const [createForm] = Form.useForm<CreateIssueFormValues>();
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [uncertain, setUncertain] = useState(false);
    const attempt = useRef<{ dto: CreateIssueDto; key: string } | null>(null);
    const submitting = useRef(false);
    const [issueLines, setIssueLines] = useState<IssueFormLineItem[]>([
      { key: 'line-1', itemId: '', quantity: 1, notes: '' },
    ]);

    const [itemSearch, setItemSearch] = useState('');
    const [itemTerm, setItemTerm] = useState('');
    const [selectedItems, setSelectedItems] = useState<
      Record<string, InventoryItemView>
    >({});

    useEffect(() => {
      const timer = window.setTimeout(() => setItemTerm(itemSearch.trim()), 250);
      return () => window.clearTimeout(timer);
    }, [itemSearch]);

    const itemPicker = useInfiniteQuery({
      queryKey: ['inventory', 'items', 'issue-picker', itemTerm],
      initialPageParam: 1,
      queryFn: ({ pageParam, signal }) =>
        inventoryApi.getItems(
          {
            page: pageParam,
            limit: 20,
            search: itemTerm || undefined,
            isActive: true,
          },
          signal,
        ),
      getNextPageParam: ({ data: { pagination } }) =>
        pagination.page < pagination.totalPages
          ? pagination.page + 1
          : undefined,
      enabled: canCreate && open,
    });

    const activeItems = useMemo(
      () => itemPicker.data?.pages.flatMap(({ data }) => data.items) ?? [],
      [itemPicker.data],
    );
    const itemMap = useMemo(() => {
      const map = new Map(Object.entries(selectedItems));
      for (const item of activeItems) map.set(item.id, item);
      return map;
    }, [activeItems, selectedItems]);

    const createMutation = useMutation({
      mutationFn: ({ dto, key }: { dto: CreateIssueDto; key: string }) =>
        inventoryApi.createIssue(dto, key),
      onSuccess: () => {
        attempt.current = null;
        setUncertain(false);
        appMessage.success('Đã xuất kho và cập nhật tồn kho thành công!');
        setErrorMessage(null);
        createForm.resetFields();
        setIssueLines([{ key: 'line-1', itemId: '', quantity: 1, notes: '' }]);
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
        onClose();
      },
      onError: (err: unknown) => {
        const status = isAxiosError(err) ? err.response?.status : undefined;
        const ambiguous =
          status === undefined ||
          status >= 500 ||
          status === 408 ||
          (uncertain && [401, 403, 429].includes(status));
        setUncertain(ambiguous);
        if (!ambiguous) attempt.current = null;
        const msg = getInventoryErrorMessage(
          err,
          'Không thể lập phiếu xuất kho.',
        );
        setErrorMessage(msg);
        if (ambiguous) appMessage.warning('Chưa nhận được kết quả xuất kho');
        else appMessage.error(msg);
      },
      onSettled: () => {
        submitting.current = false;
      },
    });

    const handleItemSelect = (index: number, itemId: string) => {
      const chosen = itemMap.get(itemId);
      if (chosen) setSelectedItems((items) => ({ ...items, [itemId]: chosen }));

      const existingIndex = issueLines.findIndex(
        (l, i) => i !== index && l.itemId === itemId,
      );
      if (existingIndex >= 0) {
        const currentLineQty = issueLines[index]?.quantity || 1;
        const targetItem = itemMap.get(itemId);
        const updated = [...issueLines];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity:
            (Number(updated[existingIndex].quantity) || 0) + currentLineQty,
        };
        updated.splice(index, 1);
        setIssueLines(updated);
        appMessage.info(
          `Vật tư "${targetItem?.name || ''}" đã có trong phiếu, đã tự động gộp số lượng!`,
        );
        return;
      }

      const updated = [...issueLines];
      updated[index] = { ...updated[index], itemId };
      setIssueLines(updated);
    };

    const handleLineChange = <K extends keyof IssueFormLineItem>(
      index: number,
      field: K,
      value: IssueFormLineItem[K],
    ) => {
      const updated = [...issueLines];
      updated[index] = { ...updated[index], [field]: value };
      setIssueLines(updated);
    };

    const handleAddLine = () => {
      setIssueLines([
        ...issueLines,
        {
          key: `line-${Date.now()}-${Math.random()}`,
          itemId: '',
          quantity: 1,
          notes: '',
        },
      ]);
    };

    const handleRemoveLine = (index: number) => {
      if (issueLines.length === 1) {
        appMessage.warning('Phiếu xuất kho phải có ít nhất 1 mặt hàng.');
        return;
      }
      const updated = [...issueLines];
      updated.splice(index, 1);
      setIssueLines(updated);
    };

    const handleCreateSubmit = async () => {
      if (submitting.current) return;
      submitting.current = true;
      if (attempt.current) {
        createMutation.mutate(attempt.current);
        return;
      }
      try {
        setErrorMessage(null);
        const values = await createForm.validateFields();

        if (issueLines.length === 0) {
          appMessage.error('Vui lòng thêm ít nhất một mặt hàng xuất kho');
          return;
        }

        for (let i = 0; i < issueLines.length; i++) {
          const line = issueLines[i];
          if (!line.itemId) {
            appMessage.error(`Dòng ${i + 1}: Vui lòng chọn mặt hàng vật tư`);
            return;
          }
          if (!line.quantity || Number(line.quantity) <= 0) {
            appMessage.error(`Dòng ${i + 1}: Số lượng xuất phải lớn hơn 0`);
            return;
          }

          const itemInfo = itemMap.get(line.itemId);
          if (itemInfo) {
            const availableStock = parseFloat(itemInfo.currentStock) || 0;
            if (line.quantity > availableStock) {
              appMessage.warning(
                `Cảnh báo: Dòng ${i + 1} (${itemInfo.name}) yêu cầu xuất ${formatInventoryQuantity(line.quantity)} trong khi tồn kho hiện tại chỉ có ${formatInventoryQuantity(availableStock)} ${itemInfo.unit}`,
              );
            }
          }
        }

        const aggregated = new Map<
          string,
          { quantity: number; notes?: string }
        >();
        for (const line of issueLines) {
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
              notes: line.notes?.trim() || undefined,
            });
          }
        }

        const itemsDto: CreateIssueItemDto[] = Array.from(
          aggregated.entries(),
        ).map(([itemId, val]) => ({
          itemId,
          quantity: val.quantity.toFixed(2),
          notes: val.notes || null,
        }));

        const dto: CreateIssueDto = {
          issueNumber: values.issueNumber?.trim() || undefined,
          department: values.department.trim(),
          purpose: values.purpose?.trim() || null,
          issueDate: values.issueDate
            ? values.issueDate.format('YYYY-MM-DD')
            : undefined,
          notes: values.notes?.trim() || null,
          items: itemsDto,
        };

        attempt.current = { dto, key: createIdempotencyKey('stock-issue') };
        createMutation.mutate(attempt.current);
      } catch {
        // validation error
      } finally {
        if (!attempt.current) submitting.current = false;
      }
    };

    return (
      <Modal
        title={
          <Space>
            <ExportOutlined style={{ color: '#1b4d3e' }} />
            <span>Lập Phiếu Xuất Kho Vật Tư</span>
          </Space>
        }
        open={open}
        onCancel={() => {
          if (submitting.current || uncertain) return;
          setErrorMessage(null);
          onClose();
        }}
        onOk={handleCreateSubmit}
        okText={uncertain ? 'Kiểm tra / Thử lại' : 'Hoàn tất xuất kho'}
        cancelText="Hủy bỏ"
        cancelButtonProps={{ disabled: uncertain || createMutation.isPending }}
        mask={{ closable: false }}
        closable={!uncertain && !createMutation.isPending}
        confirmLoading={createMutation.isPending}
        destroyOnHidden={false}
        width={820}
      >
        {errorMessage && (
          <Alert
            title={
              uncertain
                ? 'Chưa nhận được kết quả xuất kho'
                : 'Không thể thực hiện xuất kho'
            }
            description={
              uncertain
                ? 'Thử lại cùng phiếu để kiểm tra kết quả. Hệ thống chỉ trừ tồn một lần.'
                : errorMessage
            }
            type={uncertain ? 'warning' : 'error'}
            showIcon
            style={{ marginTop: 12, marginBottom: 12 }}
            closable={!uncertain}
            onClose={() => setErrorMessage(null)}
          />
        )}

        <Alert
          type="info"
          showIcon
          title="Vật tư dùng khi dọn phòng được ghi tại nhiệm vụ buồng phòng"
          description="Phiếu xuất được tạo tự động khi gửi nghiệm thu. Kiểm tra lịch sử nhiệm vụ trước khi lập phiếu thủ công để tránh xuất trùng."
          style={{ marginBottom: 16 }}
        />

        <Form
          form={createForm}
          disabled={uncertain || createMutation.isPending}
          layout="vertical"
          style={{ marginTop: 12 }}
          initialValues={{
            issueDate: hotelDate ? dayjs(hotelDate) : undefined,
          }}
        >
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="department"
                label="Bộ phận / Phòng ban nhận"
                rules={[
                  {
                    required: true,
                    message: 'Vui lòng chọn hoặc nhập bộ phận nhận',
                  },
                ]}
              >
                <Select
                  placeholder="Chọn hoặc nhập tên bộ phận..."
                  showSearch
                  allowClear
                  options={DEPARTMENT_OPTIONS}
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={6}>
              <Form.Item
                name="issueDate"
                label="Ngày xuất kho"
                rules={[{ required: true, message: 'Chọn ngày xuất' }]}
              >
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>

            <Col xs={24} sm={6}>
              <Form.Item
                name="issueNumber"
                label="Số phiếu xuất"
                extra="Tự sinh nếu để trống"
              >
                <Input placeholder="Ví dụ: PXK-20261019-01" maxLength={50} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="purpose" label="Mục đích sử dụng">
                <Input
                  placeholder="Ví dụ: Thay thế đồ vải tầng 3, Phục vụ khách VIP..."
                  maxLength={500}
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item name="notes" label="Ghi chú thêm">
                <Input
                  placeholder="Người nhận thực tế, yêu cầu đặc biệt..."
                  maxLength={500}
                />
              </Form.Item>
            </Col>
          </Row>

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
              Danh sách vật tư yêu cầu xuất ({issueLines.length} mặt hàng)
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
            {issueLines.map((line, idx) => {
              const selectedItem = itemMap.get(line.itemId);
              const options =
                selectedItem &&
                !activeItems.some(({ id }) => id === selectedItem.id)
                  ? [selectedItem, ...activeItems]
                  : activeItems;
              const currentStockNum = selectedItem
                ? parseFloat(selectedItem.currentStock) || 0
                : 0;
              const isOverStock =
                selectedItem && line.quantity > currentStockNum;

              return (
                <Row
                  key={line.key}
                  gutter={8}
                  align="middle"
                  style={{
                    marginBottom: idx < issueLines.length - 1 ? 10 : 0,
                    paddingBottom: idx < issueLines.length - 1 ? 10 : 0,
                    borderBottom:
                      idx < issueLines.length - 1
                        ? '1px dashed #e2e8f0'
                        : 'none',
                  }}
                >
                  <Col xs={24} sm={11}>
                    <Select
                      placeholder="Chọn mặt hàng xuất..."
                      value={line.itemId || undefined}
                      onChange={(val) => handleItemSelect(idx, val)}
                      style={{ width: '100%' }}
                      showSearch
                      filterOption={false}
                      onSearch={setItemSearch}
                      onOpenChange={(isOpen) => {
                        if (isOpen) {
                          setItemSearch('');
                          setItemTerm('');
                        }
                      }}
                      loading={itemPicker.isFetching}
                      notFoundContent={
                        itemPicker.isError ? (
                          <Button onClick={() => void itemPicker.refetch()}>
                            Thử lại
                          </Button>
                        ) : itemPicker.isFetching ? (
                          'Đang tải vật tư…'
                        ) : (
                          'Không tìm thấy vật tư'
                        )
                      }
                      onPopupScroll={({ currentTarget }) => {
                        const { scrollTop, clientHeight, scrollHeight } =
                          currentTarget as HTMLDivElement;
                        if (
                          scrollTop + clientHeight >= scrollHeight - 24 &&
                          itemPicker.hasNextPage &&
                          !itemPicker.isFetching
                        ) {
                          void itemPicker.fetchNextPage();
                        }
                      }}
                      options={options.map((item) => ({
                        label: `${item.name} (${item.code}) [Tồn: ${formatInventoryQuantity(item.currentStock)} ${item.unit}]`,
                        value: item.id,
                      }))}
                    />
                  </Col>

                  <Col xs={12} sm={5}>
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
                        status={isOverStock ? 'warning' : ''}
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
                    <div style={{ paddingLeft: 4 }}>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        Khả dụng:
                      </Text>
                      <br />
                      <Text
                        strong
                        style={{
                          color: isOverStock ? '#b91c1c' : '#1b4d3e',
                          fontSize: 12,
                        }}
                      >
                        {selectedItem
                          ? `${formatInventoryQuantity(selectedItem.currentStock)} ${selectedItem.unit}`
                          : '-'}
                      </Text>
                    </div>
                  </Col>

                  <Col xs={20} sm={3}>
                    <Input
                      placeholder="Ghi chú"
                      value={line.notes}
                      onChange={(e) =>
                        handleLineChange(idx, 'notes', e.target.value)
                      }
                    />
                  </Col>

                  <Col xs={4} sm={1} style={{ textAlign: 'center' }}>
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
        </Form>
      </Modal>
    );
  });
