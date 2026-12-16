import React, { useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Input,
  Modal,
  Select,
  Space,
  Typography,
} from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import type { RoomItem } from '../../../types/rooms.types.ts';
import type { StaySummaryItem } from '../../../types/stays.types.ts';

const { Text } = Typography;

export interface TransferRoomModalProps {
  open: boolean;
  stay: StaySummaryItem | null;
  eligibleRooms: RoomItem[];
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (stayId: string, toRoomId: string, reason: string) => void;
}

export const TransferRoomModal: React.FC<TransferRoomModalProps> = React.memo(
  ({ open, stay, eligibleRooms, confirmLoading, onCancel, onConfirm }) => {
    const { message: appMessage } = AntdApp.useApp();
    const [toRoomId, setToRoomId] = useState<string | null>(null);
    const [reason, setReason] = useState<string>('');
    const [prevOpen, setPrevOpen] = useState(open);

    if (open && !prevOpen) {
      setPrevOpen(true);
      setToRoomId(null);
      setReason('');
    } else if (!open && prevOpen) {
      setPrevOpen(false);
    }

    const handleOk = () => {
      if (!stay) return;
      if (!toRoomId) {
        appMessage.warning('Vui lòng chọn phòng vật lý đích để chuyển khách!');
        return;
      }
      if (!reason.trim()) {
        appMessage.warning('Vui lòng nhập lý do chuyển phòng!');
        return;
      }
      onConfirm(stay.stayId, toRoomId, reason.trim());
    };

    if (!stay) return null;

    return (
      <Modal
        title={
          <Space>
            <SwapOutlined style={{ color: '#fa8c16' }} />
            <span>Đổi phòng - Phòng hiện tại: #{stay.room.roomNumber}</span>
          </Space>
        }
        open={open}
        onCancel={onCancel}
        onOk={handleOk}
        confirmLoading={confirmLoading}
        okText="Xác nhận Đổi phòng"
        cancelText="Đóng"
      >
        <Space
          orientation="vertical"
          size="middle"
          style={{ width: '100%', marginTop: 8 }}
        >
          <Alert
            type="info"
            showIcon
            title="Quy định đổi phòng giữa kỳ"
            description={`Phòng mới bắt buộc phải cùng hạng phòng (${stay.roomType.name}) và đang ở trạng thái Sẵn sàng. Phòng cũ #${stay.room.roomNumber} sẽ tự động chuyển sang trạng thái Chờ dọn để buồng phòng dọn dẹp.`}
          />

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Chọn phòng đích sẵn sàng:{' '}
              <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            {eligibleRooms.length === 0 ? (
              <Alert
                type="warning"
                showIcon
                title="Không có phòng thay thế!"
                description={`Hiện không có phòng vật lý nào khác cùng hạng "${stay.roomType.name}" đang ở trạng thái Sẵn sàng.`}
              />
            ) : (
              <Select
                placeholder="Chọn số phòng mới..."
                style={{ width: '100%' }}
                value={toRoomId}
                onChange={(val) => setToRoomId(val)}
                options={eligibleRooms.map((r) => ({
                  value: r.id,
                  label: `Phòng #${r.roomNumber} (Tầng ${r.floorNumber}) — [Sẵn sàng]`,
                }))}
              />
            )}
          </div>

          <div style={{ paddingBottom: 16 }}>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Lý do đổi phòng: <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            <Input.TextArea
              rows={3}
              placeholder="Vui lòng nhập rõ lý do đổi phòng (VD: Điều hòa kêu to, khách yêu cầu đổi tầng cao, sự cố kỹ thuật...)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={2000}
              showCount
            />
          </div>
        </Space>
      </Modal>
    );
  },
);
