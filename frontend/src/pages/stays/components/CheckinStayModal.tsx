import React, { useMemo, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Card,
  Descriptions,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { LoginOutlined, WarningOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { ReservationDetailItem } from '../../../types/reservations.types.ts';
import type { RoomItem } from '../../../types/rooms.types.ts';

const { Text } = Typography;

type ReservationRoomItem = ReservationDetailItem['rooms'][number];

export interface CheckinConfirmPayload {
  reservationId: string;
  reservationRoomId: string;
  roomId: string;
  notes?: string | null;
}

export interface CheckinStayModalProps {
  open: boolean;
  hotelDate?: string;
  reservation: ReservationDetailItem | null;
  allRoomsList: RoomItem[];
  confirmLoading: boolean;
  onCancel: () => void;
  onConfirm: (payload: CheckinConfirmPayload) => void;
}

export const CheckinStayModal: React.FC<CheckinStayModalProps> = React.memo(
  ({
    open,
    hotelDate,
    reservation,
    allRoomsList,
    confirmLoading,
    onCancel,
    onConfirm,
  }) => {
    const { message: appMessage } = AntdApp.useApp();
    const [selectedRoomItem, setSelectedRoomItem] =
      useState<ReservationRoomItem | null>(null);
    const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
    const [notes, setNotes] = useState<string>('');
    const [prevOpen, setPrevOpen] = useState(open);

    if (open && !prevOpen) {
      setPrevOpen(true);
      const firstUnchecked = reservation?.rooms.find((r) => !r.stay);
      setSelectedRoomItem(firstUnchecked || reservation?.rooms[0] || null);
      setSelectedRoomId(null);
      setNotes('');
    } else if (!open && prevOpen) {
      setPrevOpen(false);
    }

    const eligibleRoomsForCheckin = useMemo(() => {
      if (!selectedRoomItem) return [];
      return allRoomsList.filter(
        (r) =>
          r.roomType.id === selectedRoomItem.roomType.id &&
          r.housekeepingStatus === 'READY' &&
          r.physicalStatus === 'ACTIVE' &&
          r.occupancyStatus === 'VACANT' &&
          r.isActive !== false,
      );
    }, [allRoomsList, selectedRoomItem]);

    const handleOk = () => {
      if (!reservation || !selectedRoomItem) return;
      if (!selectedRoomId) {
        appMessage.warning(
          'Vui lòng chọn phòng vật lý sẵn sàng để gán cho khách!',
        );
        return;
      }
      onConfirm({
        reservationId: reservation.id,
        reservationRoomId: selectedRoomItem.id,
        roomId: selectedRoomId,
        notes: notes.trim() || null,
      });
    };

    if (!reservation || !selectedRoomItem) return null;

    return (
      <Modal
        title={
          <Space>
            <LoginOutlined style={{ color: '#1677ff' }} />
            <span>Thủ tục Nhận phòng (Check-in)</span>
          </Space>
        }
        open={open}
        onCancel={onCancel}
        onOk={handleOk}
        confirmLoading={confirmLoading}
        okText="Xác nhận Check-in & Gán phòng"
        cancelText="Đóng"
        width={650}
      >
        <Space
          orientation="vertical"
          size="middle"
          style={{ width: '100%', marginTop: 8 }}
        >
          <Card size="small" style={{ borderRadius: 8, background: '#f8fafc' }}>
            <Descriptions
              size="small"
              column={{ xs: 1, sm: 1, md: 2 }}
              bordered={false}
            >
              <Descriptions.Item label="Mã đặt phòng">
                <Text strong style={{ color: '#1677ff' }}>
                  {reservation.confirmationCode}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Khách hàng">
                <Text strong>{reservation.bookerGuest?.fullName}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Ngày nhận phòng">
                <Text strong>
                  {dayjs(reservation.checkInDate).format('DD/MM/YYYY')}
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Ngày trả phòng">
                <Text strong>
                  {dayjs(reservation.checkOutDate).format('DD/MM/YYYY')}
                </Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          {reservation.rooms.length > 1 && (
            <div>
              <Text strong style={{ display: 'block', marginBottom: 6 }}>
                Chọn phòng cần làm thủ tục check-in trong đơn (
                {reservation.rooms.length} phòng):
              </Text>
              <Select
                style={{ width: '100%' }}
                value={selectedRoomItem.id}
                onChange={(roomId) => {
                  const found = reservation.rooms.find((r) => r.id === roomId);
                  if (found) {
                    setSelectedRoomItem(found);
                    setSelectedRoomId(null);
                  }
                }}
                options={reservation.rooms.map((r, idx) => ({
                  value: r.id,
                  label: `Phòng ${idx + 1}: ${r.roomType.name} (${r.adults} NL, ${r.children} TE) ${
                    r.stay ? '● [ĐÃ NHẬN]' : '○ [CHỜ CHECK-IN]'
                  }`,
                  disabled: Boolean(r.stay),
                }))}
              />
            </div>
          )}

          <div
            style={{
              background: '#e6f4ff',
              padding: '10px 14px',
              borderRadius: 6,
            }}
          >
            <Row justify="space-between" align="middle">
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Hạng phòng cần gán:
                </Text>
                <div
                  style={{ fontSize: 16, fontWeight: 700, color: '#0958d9' }}
                >
                  {selectedRoomItem.roomType.name} (
                  {selectedRoomItem.roomType.code})
                </div>
              </div>
              <Tag color="blue">
                {selectedRoomItem.adults} Người lớn •{' '}
                {selectedRoomItem.children} Trẻ em
              </Tag>
            </Row>
          </div>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Chọn phòng sẵn sàng: <span style={{ color: '#ff4d4f' }}>*</span>
            </Text>
            {eligibleRoomsForCheckin.length === 0 ? (
              <Alert
                type="warning"
                showIcon
                icon={<WarningOutlined />}
                title="Không có phòng nào sẵn sàng!"
                description={`Hiện không có phòng vật lý nào thuộc hạng "${selectedRoomItem.roomType.name}" đang ở trạng thái Sẵn sàng. Vui lòng thông báo cho bộ phận Buồng phòng kiểm tra và dọn phòng trước khi làm thủ tục.`}
              />
            ) : (
              <Select
                placeholder="Chọn số phòng vật lý..."
                style={{ width: '100%' }}
                value={selectedRoomId}
                onChange={(val) => setSelectedRoomId(val)}
                options={eligibleRoomsForCheckin.map((r) => ({
                  value: r.id,
                  label: `Phòng #${r.roomNumber} (Tầng ${r.floorNumber}) — [Sẵn sàng]`,
                }))}
              />
            )}
          </div>

          {reservation.checkInDate.slice(0, 10) !== hotelDate && (
            <Alert
              type="warning"
              showIcon
              title="Lưu ý ngày nhận phòng"
              description={`Đơn đặt phòng này có ngày nhận phòng là ${dayjs(
                reservation.checkInDate,
              ).format(
                'DD/MM/YYYY',
              )}. Theo chính sách hệ thống, check-in chỉ được phép thực hiện vào đúng ngày khách đến đã đặt.`}
            />
          )}

          <div style={{ paddingBottom: 16 }}>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú khi nhận phòng:
            </Text>
            <Input.TextArea
              rows={2}
              placeholder="VD: Khách gửi hành lý tại lễ tân, bàn giao 2 chìa khóa thẻ từ..."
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
