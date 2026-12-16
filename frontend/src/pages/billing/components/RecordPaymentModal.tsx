import React, { useEffect } from 'react';
import {
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Space,
  Typography,
} from 'antd';
import { DollarOutlined } from '@ant-design/icons';
import type {
  CreatePaymentDto,
  PaymentMethod,
} from '../../../types/billing.types.ts';
import { validFinalCharge } from '../../../utils/folioSettlement.ts';

const { Text } = Typography;

interface RecordPaymentFormValues {
  paymentType: 'PAYMENT' | 'DEPOSIT';
  paymentMethod: PaymentMethod;
  amount: string;
  referenceNumber?: string;
  confirmedReceived: boolean;
}

export interface RecordPaymentModalProps {
  open: boolean;
  outstandingBalance?: string;
  isTerminalReservation: boolean;
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (dto: CreatePaymentDto) => void;
  onSwitchToQr: (defaults: {
    amount: string;
    paymentType: 'DEPOSIT' | 'PAYMENT';
  }) => void;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = React.memo(
  ({
    open,
    outstandingBalance,
    isTerminalReservation,
    confirmLoading,
    onCancel,
    onSubmit,
    onSwitchToQr,
  }) => {
    const [form] = Form.useForm<RecordPaymentFormValues>();
    const paymentMethodWatch = Form.useWatch('paymentMethod', form);

    useEffect(() => {
      if (!open) return;
      form.resetFields();
      const balance = parseFloat(outstandingBalance ?? '0');
      form.setFieldsValue({
        paymentType: 'PAYMENT',
        paymentMethod: 'CASH',
        amount: balance > 0 ? outstandingBalance : undefined,
        confirmedReceived: false,
      });
    }, [form, open, outstandingBalance]);

    const handleCancel = () => {
      form.resetFields();
      onCancel();
    };

    const handleFinish = (values: RecordPaymentFormValues) => {
      onSubmit({
        paymentType: values.paymentType,
        paymentMethod: values.paymentMethod,
        amount: String(values.amount),
        referenceNumber: values.referenceNumber?.trim() || null,
        confirmedReceived: true,
      });
    };

    return (
      <Modal
        title={
          <Space>
            <DollarOutlined style={{ color: '#1b4d3e' }} />
            <span>Ghi nhận Thu tiền / Nhận đặt cọc</span>
          </Space>
        }
        open={open}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Xác nhận thu tiền"
        cancelText="Hủy"
        confirmLoading={confirmLoading}
        afterClose={() => form.resetFields()}
      >
        <Form<RecordPaymentFormValues>
          form={form}
          layout="vertical"
          onFinish={handleFinish}
        >
          <Form.Item
            name="paymentType"
            label="Loại giao dịch"
            rules={[{ required: true }]}
          >
            <Radio.Group buttonStyle="solid">
              <Radio.Button value="PAYMENT">Thanh toán công nợ</Radio.Button>
              <Radio.Button value="DEPOSIT" disabled={isTerminalReservation}>
                Nhận tiền đặt cọc
              </Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item
            name="paymentMethod"
            label="Phương thức thanh toán"
            rules={[{ required: true }]}
          >
            <Radio.Group buttonStyle="solid">
              <Radio.Button value="CASH">💵 Tiền mặt</Radio.Button>
              <Radio.Button value="BANK_TRANSFER">💳 Chuyển khoản</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item
            name="amount"
            label="Số tiền thực thu (VND)"
            rules={[
              { required: true, message: 'Vui lòng nhập số tiền' },
              {
                validator: async (_, value: unknown) => {
                  if (!validFinalCharge(value) || Number(value) <= 0) {
                    throw new Error('Nhập số đồng nguyên lớn hơn 0');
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
              placeholder="Nhập số tiền VND..."
            />
          </Form.Item>

          {paymentMethodWatch === 'BANK_TRANSFER' && (
            <Button
              style={{ marginBottom: 16 }}
              onClick={() => {
                onSwitchToQr({
                  amount: String(form.getFieldValue('amount') ?? ''),
                  paymentType: form.getFieldValue('paymentType') ?? 'PAYMENT',
                });
              }}
            >
              Hiển thị QR để khách chuyển khoản
            </Button>
          )}

          {paymentMethodWatch === 'BANK_TRANSFER' && (
            <Form.Item
              name="referenceNumber"
              label="Mã tham chiếu ngân hàng"
              rules={[
                {
                  required: true,
                  message: 'Bắt buộc nhập mã tham chiếu giao dịch chuyển khoản',
                },
              ]}
              extra="Bắt buộc đối với thanh toán chuyển khoản để phục vụ đối soát kế toán."
            >
              <Input placeholder="VD: FT261015099238, MB_TRANS_8892..." />
            </Form.Item>
          )}

          <Form.Item
            name="confirmedReceived"
            valuePropName="checked"
            rules={[
              {
                validator: async (_, value: boolean) => {
                  if (!value) {
                    return Promise.reject(
                      new Error(
                        'Nhân viên phải cam kết xác nhận đã thực nhận tiền vào quỹ',
                      ),
                    );
                  }
                },
              },
            ]}
          >
            <Checkbox>
              <Text strong style={{ color: '#1b4d3e' }}>
                Tôi cam kết đã thực nhận đủ số tiền trên vào tài khoản hoặc két
                tiền của khách sạn.
              </Text>
            </Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    );
  },
);
