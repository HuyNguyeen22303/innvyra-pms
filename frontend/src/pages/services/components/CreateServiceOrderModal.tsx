import React from 'react';
import {
  Alert,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Typography,
} from 'antd';
import {
  InfoCircleOutlined,
  MinusCircleOutlined,
  PlusOutlined,
  ShoppingOutlined,
} from '@ant-design/icons';
import { billingApi } from '../../../api/billing.api.ts';
import { reservationsApi } from '../../../api/reservations.api.ts';
import { staysApi } from '../../../api/stays.api.ts';
import { PaginatedSelect } from '../../../components/PaginatedSelect.tsx';
import type { CreateServiceOrderDto } from '../../../types/billing.types.ts';
import { formatVndCurrency as formatVND } from '../../../utils/currency.ts';

const { Text } = Typography;

interface ServiceOrderLineValue {
  serviceId: string;
  quantity: number;
}

interface CreateServiceOrderFormValues {
  reservationId: string;
  stayId?: string;
  items: ServiceOrderLineValue[];
  notes?: string;
}

export interface CreateServiceOrderModalProps {
  open: boolean;
  confirmLoading: boolean;
  onCancel: () => void;
  onSubmit: (dto: CreateServiceOrderDto) => void;
}

export const CreateServiceOrderModal: React.FC<CreateServiceOrderModalProps> =
  React.memo(({ open, confirmLoading, onCancel, onSubmit }) => {
    const [form] = Form.useForm<CreateServiceOrderFormValues>();
    const formReservationId = Form.useWatch('reservationId', form);

    const handleCancel = () => {
      form.resetFields();
      onCancel();
    };

    const handleFinish = (values: CreateServiceOrderFormValues) => {
      const stayIdVal =
        values.stayId && values.stayId !== 'undefined'
          ? String(values.stayId).trim()
          : undefined;
      onSubmit({
        reservationId: String(values.reservationId).trim(),
        stayId: stayIdVal || undefined,
        items: values.items.map((it) => ({
          serviceId: String(it.serviceId).trim(),
          quantity: Number(it.quantity),
        })),
        notes: values.notes?.trim() || null,
      });
    };

    return (
      <Modal
        title={
          <Space>
            <ShoppingOutlined style={{ color: '#1b4d3e' }} />
            <span>Ghi nhận Yêu cầu Dịch vụ mới</span>
          </Space>
        }
        open={open}
        width={680}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Tạo yêu cầu"
        cancelText="Hủy"
        confirmLoading={confirmLoading}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          title="Chính sách chốt giá dịch vụ"
          description="Đơn giá của từng dịch vụ được chụp (snapshot) cố định tại thời điểm tạo đơn. Khi bấm Hoàn thành, tiền dịch vụ sẽ tự động ghi nợ vào Sổ công nợ Folio."
          style={{ marginBottom: 16 }}
        />

        <Form
          form={form}
          layout="vertical"
          initialValues={{ items: [{ quantity: 1 }] }}
          onFinish={handleFinish}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="reservationId"
                label="Đơn đặt phòng"
                rules={[
                  { required: true, message: 'Vui lòng chọn đơn đặt phòng' },
                ]}
              >
                <PaginatedSelect
                  placeholder="Chọn đơn đặt phòng..."
                  lookupKey={['reservations', 'service-order']}
                  loadPage={({ search, ...params }, signal) =>
                    reservationsApi.getAll(
                      { ...params, eligibleForService: true, lookup: search },
                      signal,
                    )
                  }
                  formatOption={(reservation) =>
                    `${reservation.bookerGuest?.fullName || 'Khách'} - Mã đặt: #${reservation.confirmationCode} (${reservation.status})`
                  }
                  onChange={() => form.setFieldValue('stayId', undefined)}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="stayId" label="Phòng nhận dịch vụ (tùy chọn)">
                <PaginatedSelect
                  key={formReservationId}
                  autoPick="single"
                  allowClear
                  placeholder={
                    formReservationId
                      ? 'Gắn theo phòng lưu trú...'
                      : 'Chọn đơn đặt phòng trước...'
                  }
                  disabled={!open || !formReservationId}
                  lookupKey={['stays', 'service-order', formReservationId]}
                  loadPage={async (params, signal) => {
                    const result = await staysApi.getAll(
                      {
                        ...params,
                        reservationId: formReservationId,
                        status: 'CHECKED_IN',
                      },
                      signal,
                    );
                    return {
                      ...result,
                      data: {
                        ...result.data,
                        items: result.data.items.map((stay) => ({
                          ...stay,
                          id: stay.stayId,
                        })),
                      },
                    };
                  }}
                  loadSelected={async (id, signal) => {
                    const result = await staysApi.getById(id, signal);
                    return {
                      ...result,
                      data: { ...result.data, id: result.data.stayId },
                    };
                  }}
                  formatOption={(stay) =>
                    `Phòng #${stay.room.roomNumber} - ${stay.roomType.name} (${stay.bookerGuest?.fullName || 'Khách lưu trú'})`
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            Danh sách món / dịch vụ:
          </Text>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <Row
                    key={key}
                    gutter={12}
                    align="middle"
                    style={{ marginBottom: 8 }}
                  >
                    <Col xs={20} sm={14}>
                      <Form.Item
                        {...restField}
                        name={[name, 'serviceId']}
                        rules={[{ required: true, message: 'Chọn dịch vụ' }]}
                        style={{ margin: 0 }}
                      >
                        <PaginatedSelect
                          placeholder="Chọn dịch vụ từ danh mục..."
                          lookupKey={[
                            'billing-services',
                            'active',
                            'service-order',
                          ]}
                          loadPage={(params, signal) =>
                            billingApi.getServices(
                              { ...params, isActive: 'true' },
                              signal,
                            )
                          }
                          formatOption={(service) =>
                            `${service.name} (${service.code}) · ${formatVND(service.price)} / ${service.unit}`
                          }
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={20} sm={7}>
                      <Form.Item
                        {...restField}
                        name={[name, 'quantity']}
                        rules={[{ required: true, message: 'Nhập SL' }]}
                        style={{ margin: 0 }}
                      >
                        <InputNumber
                          min={1}
                          max={1000}
                          placeholder="Số lượng"
                          style={{ width: '100%' }}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={4} sm={3}>
                      {fields.length > 1 && (
                        <Button
                          type="text"
                          danger
                          icon={<MinusCircleOutlined />}
                          onClick={() => remove(name)}
                        />
                      )}
                    </Col>
                  </Row>
                ))}
                <Form.Item style={{ marginTop: 8 }}>
                  <Button
                    type="dashed"
                    onClick={() => add()}
                    block
                    icon={<PlusOutlined />}
                  >
                    Thêm dịch vụ khác vào đơn
                  </Button>
                </Form.Item>
              </>
            )}
          </Form.List>

          <Form.Item name="notes" label="Ghi chú yêu cầu dịch vụ">
            <Input.TextArea
              rows={2}
              placeholder="VD: Giao lên phòng lúc 19:30, ít đá, ủi gấp đồ trước 18:00..."
            />
          </Form.Item>
        </Form>
      </Modal>
    );
  });
