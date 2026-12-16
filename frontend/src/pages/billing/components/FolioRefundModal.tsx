import React, { useEffect } from 'react';
import {
  Alert,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Typography,
} from 'antd';
import { RollbackOutlined } from '@ant-design/icons';
import type {
  CreateRefundDto,
  PaymentRecord,
} from '../../../types/billing.types.ts';
import {
  formatFolioMoney,
  validFinalCharge,
} from '../../../utils/folioSettlement.ts';

const { Text } = Typography;

interface FolioRefundFormValues {
  amount: string;
  reason: string;
  referenceNumber?: string;
  confirmedRefunded: boolean;
}

export interface FolioRefundModalProps {
  open: boolean;
  targetPayment: PaymentRecord | null;
  maxRefundAmount: string;
  isTerminalReservation: boolean;
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (paymentId: string, dto: CreateRefundDto) => void;
}

export const FolioRefundModal: React.FC<FolioRefundModalProps> = React.memo(
  ({
    open,
    targetPayment,
    maxRefundAmount,
    isTerminalReservation,
    confirmLoading,
    onCancel,
    onSubmit,
  }) => {
    const [form] = Form.useForm<FolioRefundFormValues>();

    useEffect(() => {
      if (!open || !targetPayment) return;
      form.setFieldsValue({
        amount: maxRefundAmount,
        reason: undefined,
        referenceNumber: undefined,
        confirmedRefunded: false,
      });
    }, [form, maxRefundAmount, open, targetPayment]);

    const handleCancel = () => {
      form.resetFields();
      onCancel();
    };

    const handleFinish = (values: FolioRefundFormValues) => {
      if (!targetPayment) return;
      onSubmit(targetPayment.id, {
        amount: String(values.amount),
        reason: values.reason.trim(),
        referenceNumber: values.referenceNumber?.trim() || null,
        confirmedRefunded: true,
      });
    };

    return (
      <Modal
        title={
          <Space>
            <RollbackOutlined style={{ color: '#cf1322' }} />
            <span>Ghi nhận Hoàn tiền — Giao dịch #{targetPayment?.id}</span>
          </Space>
        }
        open={open}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Xác nhận Hoàn tiền"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        confirmLoading={confirmLoading}
        afterClose={() => form.resetFields()}
      >
        <Alert
          type="warning"
          showIcon
          title="Quy tắc hoàn tiền"
          description={
            isTerminalReservation
              ? 'Ghi nhận khoản đã thực trả khách sau đối soát. Mức hoàn được giới hạn bởi tiền dư của folio và phần chưa hoàn của phiếu thu gốc.'
              : 'Hoàn tiền làm tăng số dư folio. Mức hoàn được giới hạn bởi phần chưa hoàn của phiếu thu gốc và tiền thực giữ.'
          }
          style={{ marginBottom: 16 }}
        />

        <Form<FolioRefundFormValues>
          form={form}
          layout="vertical"
          onFinish={handleFinish}
        >
          <Form.Item
            name="amount"
            label={`Số tiền hoàn trả (Tối đa: ${targetPayment ? formatFolioMoney(maxRefundAmount) : '0 ₫'})`}
            rules={[
              { required: true, message: 'Vui lòng nhập số tiền hoàn trả' },
              {
                validator: async (_, value: unknown) => {
                  const maxWhole = BigInt(maxRefundAmount.split('.')[0] ?? '0');
                  if (
                    !validFinalCharge(value) ||
                    Number(value) <= 0 ||
                    BigInt(value.split('.')[0] ?? '0') > maxWhole
                  ) {
                    throw new Error(
                      'Số tiền hoàn vượt mức có thể hoàn hoặc không hợp lệ',
                    );
                  }
                },
              },
            ]}
          >
            <InputNumber<string>
              stringMode
              precision={0}
              min="1"
              max="9999999999999999"
              style={{ width: '100%' }}
              formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
              parser={(val) => (val ?? '').replace(/\$\s?|(,*)/g, '')}
            />
          </Form.Item>

          <Form.Item
            name="reason"
            label="Lý do hoàn trả (bắt buộc)"
            rules={[
              { required: true, message: 'Vui lòng nhập lý do hoàn tiền' },
            ]}
          >
            <Input.TextArea
              rows={3}
              placeholder="VD: Trả lại tiền đặt cọc thừa cho khách, hoàn tiền do hủy dịch vụ..."
              maxLength={2000}
              showCount
            />
          </Form.Item>

          <Form.Item
            name="referenceNumber"
            label="Mã tham chiếu ngân hàng chuyển khoản đi (nếu hoàn qua bank)"
            rules={[
              {
                required: targetPayment?.paymentMethod === 'BANK_TRANSFER',
                whitespace: true,
                message: 'Nhập mã giao dịch chuyển khoản hoàn trả thực tế',
              },
            ]}
          >
            <Input placeholder="VD: REF_MB_883921..." />
          </Form.Item>

          <Form.Item
            name="confirmedRefunded"
            valuePropName="checked"
            rules={[
              {
                validator: async (_, value: boolean) => {
                  if (!value) {
                    return Promise.reject(
                      new Error(
                        'Bắt buộc xác nhận tiền đã được hoàn trả thực tế',
                      ),
                    );
                  }
                },
              },
            ]}
          >
            <Checkbox>
              <Text strong style={{ color: '#cf1322' }}>
                Tôi xác nhận đã chi tiền hoàn trả thực tế cho khách hàng.
              </Text>
            </Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    );
  },
);
