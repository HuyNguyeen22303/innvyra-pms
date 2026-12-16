import React, { useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Input,
  Modal,
  Radio,
  Space,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  CheckOutlined,
  CloseOutlined,
} from '@ant-design/icons';
import type {
  HousekeepingTaskItem,
  InspectHousekeepingTaskDto,
} from '../../../types/operations.types.ts';

const { Text } = Typography;

export interface InspectTaskModalProps {
  open: boolean;
  task: HousekeepingTaskItem | null;
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (dto: InspectHousekeepingTaskDto) => void;
}

export const InspectTaskModal: React.FC<InspectTaskModalProps> = React.memo(
  ({ open, task, confirmLoading, onCancel, onConfirm }) => {
    const { message: appMessage } = AntdApp.useApp();
    const [passed, setPassed] = useState<boolean>(true);
    const [notes, setNotes] = useState<string>('');
    const [prevOpen, setPrevOpen] = useState(open);

    if (open && !prevOpen) {
      setPrevOpen(true);
      setPassed(true);
      setNotes('');
    } else if (!open && prevOpen) {
      setPrevOpen(false);
    }

    const handleOk = () => {
      if (!passed && !notes.trim()) {
        appMessage.error(
          'Khi từ chối nghiệm thu, bắt buộc phải nhập lý do/yêu cầu dọn lại!',
        );
        return;
      }
      onConfirm({ passed, notes: notes.trim() || undefined });
    };

    return (
      <Modal
        title={
          <Space>
            <CheckCircleOutlined
              style={{ color: passed ? '#52c41a' : '#ff4d4f' }}
            />
            <span>
              Nghiệm thu chất lượng buồng phòng — Phòng #{task?.room.roomNumber}
            </span>
          </Space>
        }
        open={open}
        onCancel={onCancel}
        onOk={handleOk}
        okText={
          passed ? 'Xác nhận Đạt chuẩn' : 'Xác nhận Không đạt (Dọn lại)'
        }
        okButtonProps={{ danger: !passed }}
        cancelText="Đóng"
        confirmLoading={confirmLoading}
      >
        <Space
          orientation="vertical"
          size={16}
          style={{ width: '100%', marginTop: 8 }}
        >
          <Alert
            type={passed ? 'success' : 'warning'}
            showIcon
            title="Quy chuẩn nghiệm thu buồng phòng"
            description={
              passed
                ? 'Nếu ĐẠT: Phòng sẽ chuyển ngay sang trạng thái Sẵn sàng để đón khách nhận phòng.'
                : 'Nếu KHÔNG ĐẠT: Nhiệm vụ sẽ quay về Chờ xử lý và phòng trở lại trạng thái Chờ dọn để nhân viên làm lại.'
            }
          />

          <div>
            <Text strong style={{ display: 'block', marginBottom: 8 }}>
              Kết quả nghiệm thu:
            </Text>
            <Radio.Group
              value={passed}
              onChange={(e) => setPassed(e.target.value)}
              size="middle"
            >
              <Radio.Button value={true} style={{ color: '#389e0d' }}>
                <CheckOutlined /> Đạt chuẩn
              </Radio.Button>
              <Radio.Button value={false} style={{ color: '#cf1322' }}>
                <CloseOutlined /> Chưa đạt
              </Radio.Button>
            </Radio.Group>
          </div>

          <div style={{ paddingBottom: 16 }}>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú nghiệm thu{' '}
              {passed ? (
                '(tùy chọn)'
              ) : (
                <span style={{ color: '#ff4d4f' }}>* (Bắt buộc)</span>
              )}
              :
            </Text>
            <Input.TextArea
              rows={3}
              placeholder={
                passed
                  ? 'Ghi chú kiểm tra (VD: Phòng thơm, đầy đủ vật phẩm, minibar niêm phong chuẩn)'
                  : 'Vui lòng nêu rõ lý do không đạt (VD: Bồn tắm còn vệt nước, chưa lau bụi bàn trang điểm)'
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              showCount
            />
          </div>
        </Space>
      </Modal>
    );
  },
);
