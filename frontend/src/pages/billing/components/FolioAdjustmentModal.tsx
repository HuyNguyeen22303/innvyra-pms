import React, { useEffect } from 'react';
import {
  Alert,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
} from 'antd';
import { FormOutlined } from '@ant-design/icons';
import type {
  CreateAdjustmentDto,
  FolioEntryType,
  FolioItemRecord,
} from '../../../types/billing.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';

interface FolioAdjustmentFormValues {
  entryType: FolioEntryType;
  amount: number;
  reason: string;
  relatedItemId?: string;
}

export interface FolioAdjustmentModalProps {
  open: boolean;
  outstandingBalance?: string;
  folioItems: FolioItemRecord[];
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (dto: CreateAdjustmentDto) => void;
}

export const FolioAdjustmentModal: React.FC<FolioAdjustmentModalProps> =
  React.memo(
    ({
      open,
      outstandingBalance,
      folioItems,
      confirmLoading,
      onCancel,
      onSubmit,
    }) => {
      const [form] = Form.useForm<FolioAdjustmentFormValues>();
      const entryTypeWatch = Form.useWatch('entryType', form);

      useEffect(() => {
        if (!open) return;
        form.resetFields();
        form.setFieldsValue({ entryType: 'DEBIT' });
      }, [form, open]);

      const handleCancel = () => {
        form.resetFields();
        onCancel();
      };

      const handleFinish = (values: FolioAdjustmentFormValues) => {
        onSubmit({
          entryType: values.entryType,
          amount: `${Math.round(values.amount)}.00`,
          reason: values.reason.trim(),
          relatedItemId: values.relatedItemId || undefined,
        });
      };

      return (
        <Modal
          title={
            <Space>
              <FormOutlined style={{ color: '#1b4d3e' }} />
              <span>Điều chỉnh Công nợ Folio</span>
            </Space>
          }
          open={open}
          onCancel={handleCancel}
          onOk={() => form.submit()}
          okText="Áp dụng điều chỉnh"
          cancelText="Hủy"
          confirmLoading={confirmLoading}
          afterClose={() => form.resetFields()}
        >
          <Alert
            type="info"
            showIcon
            title="Chính sách điều chỉnh công nợ"
            description="Ghi nợ làm tăng số tiền khách phải trả (phụ thu, đền bù đồ vỡ). Ghi có làm giảm số tiền phải trả (chiết khấu, bồi thường dịch vụ). Lưu ý: Không cho phép tạo khoản ghi có làm số dư âm."
            style={{ marginBottom: 16 }}
          />

          <Form<FolioAdjustmentFormValues>
            form={form}
            layout="vertical"
            onFinish={handleFinish}
          >
            <Form.Item
              name="entryType"
              label="Loại điều chỉnh"
              rules={[{ required: true }]}
            >
              <Radio.Group buttonStyle="solid">
                <Radio.Button value="DEBIT">Ghi nợ phát sinh (+)</Radio.Button>
                <Radio.Button value="CREDIT">Ghi có giảm trừ (-)</Radio.Button>
              </Radio.Group>
            </Form.Item>

            <Form.Item
              name="amount"
              label="Số tiền điều chỉnh (VND)"
              rules={[
                { required: true, message: 'Vui lòng nhập số tiền' },
                { type: 'number', min: 1, message: 'Số tiền phải lớn hơn 0' },
                ...(entryTypeWatch === 'CREDIT' && outstandingBalance !== undefined
                  ? [
                      {
                        validator: async (_: unknown, val: number) => {
                          const maxCredit = parseFloat(outstandingBalance);
                          if (val && maxCredit >= 0 && val > maxCredit) {
                            return Promise.reject(
                              new Error(
                                `Khoản giảm trừ không được vượt quá số dư còn lại (${formatVND(maxCredit)})`,
                              ),
                            );
                          }
                        },
                      },
                    ]
                  : []),
              ]}
            >
              <InputNumber<number>
                style={{ width: '100%' }}
                formatter={(val) =>
                  `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
                }
                parser={(val) => Number((val ?? '').replace(/\$\s?|(,*)/g, ''))}
              />
            </Form.Item>

            <Form.Item
              name="reason"
              label="Lý do điều chỉnh (bắt buộc)"
              rules={[
                { required: true, message: 'Vui lòng nhập lý do điều chỉnh' },
              ]}
            >
              <Input.TextArea
                rows={3}
                placeholder="VD: Chiết khấu phòng theo chương trình VIP, Phụ thu đồ vỡ trong phòng #102..."
                maxLength={2000}
                showCount
              />
            </Form.Item>

            <Form.Item
              name="relatedItemId"
              label="Liên kết mục phí gốc (tùy chọn)"
            >
              <Select
                allowClear
                placeholder="Chọn mục phí liên quan trong Folio nếu có..."
                options={folioItems.map((it) => ({
                  value: it.id,
                  label: `Mục #${it.id} - ${it.description} (${it.entryType === 'DEBIT' ? '+' : '-'}${formatVND(it.amount)})`,
                }))}
              />
            </Form.Item>
          </Form>
        </Modal>
      );
    },
  );
