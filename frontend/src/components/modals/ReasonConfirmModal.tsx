import React, { useState } from 'react';
import { Alert, App as AntdApp, Input, Modal, Space, Typography } from 'antd';
import type { ButtonProps } from 'antd';

const { Text } = Typography;

export interface ReasonConfirmModalAlert {
  type: 'info' | 'warning' | 'error' | 'success';
  title: React.ReactNode;
  description?: React.ReactNode;
}

export interface ReasonConfirmModalProps {
  open: boolean;
  title: React.ReactNode;
  okText: string;
  cancelText?: string;
  okButtonProps?: ButtonProps;
  confirmLoading?: boolean;
  alert?: ReasonConfirmModalAlert;
  extraContent?: React.ReactNode;
  fieldLabel: React.ReactNode;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  requiredMessage?: string;
  requiredMessageType?: 'error' | 'warning';
  initialValue?: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export const ReasonConfirmModal: React.FC<ReasonConfirmModalProps> = React.memo(
  ({
    open,
    title,
    okText,
    cancelText = 'Đóng',
    okButtonProps,
    confirmLoading = false,
    alert,
    extraContent,
    fieldLabel,
    placeholder,
    rows = 3,
    maxLength = 2000,
    required = true,
    requiredMessage = 'Vui lòng nhập nội dung xác nhận!',
    requiredMessageType = 'error',
    initialValue = '',
    onCancel,
    onConfirm,
  }) => {
    const { message: appMessage } = AntdApp.useApp();
    const [value, setValue] = useState<string>(initialValue);
    const [prevOpen, setPrevOpen] = useState<boolean>(open);

    if (open && !prevOpen) {
      setPrevOpen(true);
      setValue(initialValue);
    } else if (!open && prevOpen) {
      setPrevOpen(false);
    }

    const handleOk = () => {
      const trimmed = value.trim();
      if (required && !trimmed) {
        if (requiredMessageType === 'warning') {
          appMessage.warning(requiredMessage);
        } else {
          appMessage.error(requiredMessage);
        }
        return;
      }
      onConfirm(trimmed);
    };

    return (
      <Modal
        title={title}
        open={open}
        onCancel={onCancel}
        onOk={handleOk}
        okText={okText}
        cancelText={cancelText}
        okButtonProps={okButtonProps}
        confirmLoading={confirmLoading}
      >
        <Space orientation="vertical" size={16} style={{ width: '100%', marginTop: 8 }}>
          {alert ? (
            <Alert
              type={alert.type}
              showIcon
              title={alert.title}
              description={alert.description}
            />
          ) : null}

          {extraContent}

          <div style={{ paddingBottom: 16 }}>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              {fieldLabel}
              {required ? (
                <>
                  {' '}
                  <span style={{ color: '#ff4d4f' }}>*</span>
                </>
              ) : null}
            </Text>
            <Input.TextArea
              rows={rows}
              placeholder={placeholder}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={maxLength}
              showCount
            />
          </div>
        </Space>
      </Modal>
    );
  },
);
