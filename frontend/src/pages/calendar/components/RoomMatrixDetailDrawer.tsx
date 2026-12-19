import React from 'react';
import { Alert, Button, Descriptions, Drawer, Space, Tag, Typography } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  HomeOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { RoomTypeItem } from '../../../types/rooms.types.ts';
import { formatHotelDate } from '../../../utils/hotelDate.ts';
import type { SelectedMatrixCell } from './RoomMatrixGrid.tsx';

const { Title } = Typography;

function formatDateOnly(dateStr: string): string {
  return dateStr.split('-').reverse().join('/');
}

export interface RoomMatrixDetailDrawerProps {
  selectedCell: SelectedMatrixCell | null;
  today: string;
  timezone: string;
  isXs?: boolean;
  roomTypeMap: Map<string, RoomTypeItem>;
  onClose: () => void;
}

export const RoomMatrixDetailDrawer: React.FC<RoomMatrixDetailDrawerProps> =
  React.memo(({ selectedCell, today, timezone, isXs, roomTypeMap, onClose }) => {
    const navigate = useNavigate();

    return (
      <Drawer
        title={
          selectedCell ? (
            <Space>
              <HomeOutlined style={{ color: '#1b4d3e' }} />
              <span>
                Phòng #{selectedCell.room.roomNumber} — Ngày{' '}
                {selectedCell.date.format('DD/MM/YYYY')}
              </span>
            </Space>
          ) : (
            'Chi tiết ô phòng'
          )
        }
        open={!!selectedCell}
        onClose={onClose}
        size={isXs ? '100%' : 420}
      >
        {selectedCell && (
          <div>
            <Descriptions
              title="Thông tin phòng"
              column={1}
              bordered
              size="small"
              style={{ marginBottom: 20 }}
            >
              <Descriptions.Item label="Số phòng">
                <strong>#{selectedCell.room.roomNumber}</strong> (Tầng{' '}
                {selectedCell.room.floorNumber})
              </Descriptions.Item>
              <Descriptions.Item label="Hạng phòng">
                {roomTypeMap.get(String(selectedCell.room.roomTypeId))?.name ||
                  'Standard'}
              </Descriptions.Item>
              <Descriptions.Item label="Tình trạng buồng">
                <Tag color="cyan">{selectedCell.room.housekeepingStatus}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Tình trạng vật lý">
                <Tag
                  color={
                    selectedCell.room.physicalStatus === 'ACTIVE'
                      ? 'green'
                      : 'red'
                  }
                >
                  {selectedCell.room.physicalStatus}
                </Tag>
              </Descriptions.Item>
            </Descriptions>

            {selectedCell.stay ? (
              (() => {
                const isDueOut = selectedCell.stayPhase === 'DUE_OUT';
                const isOverdue = selectedCell.stayPhase === 'OVERDUE';
                const cardStyle = isOverdue
                  ? {
                      bg: '#fff2e8',
                      border: '#ffbb96',
                      heading: '#d4380d',
                      title: 'Khách Quá Hạn Trả Phòng',
                    }
                  : isDueOut
                    ? {
                        bg: '#fffbe6',
                        border: '#ffe58f',
                        heading: '#ad6800',
                        title: 'Khách Chờ Trả Phòng Hôm Nay',
                      }
                    : {
                        bg: '#e6f7ef',
                        border: '#95de64',
                        heading: '#1b4d3e',
                        title: 'Khách Đang Lưu Trú',
                      };
                const StayIcon =
                  isDueOut || isOverdue
                    ? ClockCircleOutlined
                    : CheckCircleOutlined;

                return (
                  <div
                    style={{
                      padding: 14,
                      backgroundColor: cardStyle.bg,
                      borderRadius: 6,
                      border: `1px solid ${cardStyle.border}`,
                      marginBottom: 20,
                    }}
                  >
                    <Title
                      level={5}
                      style={{ margin: 0, color: cardStyle.heading }}
                    >
                      <StayIcon style={{ marginRight: 6 }} /> {cardStyle.title}
                    </Title>
                    <div style={{ marginTop: 8, fontSize: 13 }}>
                      <p style={{ margin: '4px 0' }}>
                        <strong>Khách hàng:</strong>{' '}
                        {selectedCell.stay.bookerGuest?.fullName}
                      </p>
                      <p style={{ margin: '4px 0' }}>
                        <strong>Mã đặt phòng:</strong> #
                        {selectedCell.stay.confirmationCode}
                      </p>
                      <p style={{ margin: '4px 0' }}>
                        <strong>Nhận phòng lúc:</strong>{' '}
                        {formatHotelDate(
                          selectedCell.stay.actualCheckinAt,
                          timezone,
                          true,
                        )}
                      </p>
                      {selectedCell.stay.checkOutDate && (
                        <p style={{ margin: '4px 0' }}>
                          <strong>Ngày trả phòng dự kiến:</strong>{' '}
                          {formatDateOnly(selectedCell.stay.checkOutDate)}
                        </p>
                      )}
                    </div>
                    <Button
                      type="primary"
                      size="small"
                      style={{
                        backgroundColor: '#1b4d3e',
                        borderColor: '#1b4d3e',
                        marginTop: 10,
                      }}
                      onClick={() => {
                        onClose();
                        navigate('/stays');
                      }}
                    >
                      Đến trang Quản lý Lưu trú
                    </Button>
                  </div>
                );
              })()
            ) : selectedCell.block ? (
              <div
                style={{
                  padding: 14,
                  backgroundColor: '#fff1f0',
                  borderRadius: 6,
                  border: '1px solid #ffa39e',
                  marginBottom: 20,
                }}
              >
                <Title level={5} style={{ margin: 0, color: '#cf1322' }}>
                  <ToolOutlined style={{ marginRight: 6 }} /> Lệnh Khóa Phòng
                  Bảo Trì
                </Title>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  <p style={{ margin: '4px 0' }}>
                    <strong>Lý do khóa:</strong> {selectedCell.block.reason}
                  </p>
                  <p style={{ margin: '4px 0' }}>
                    <strong>Thời gian:</strong> {selectedCell.block.startDate} ➔{' '}
                    {selectedCell.block.endDate}
                  </p>
                </div>
                <Button
                  danger
                  size="small"
                  style={{ marginTop: 10 }}
                  onClick={() => {
                    onClose();
                    navigate('/maintenance');
                  }}
                >
                  Đến trang Bảo trì Kỹ thuật
                </Button>
              </div>
            ) : (
              <Alert
                type="info"
                showIcon
                title="Trống / Chưa có booking"
                description={
                  selectedCell.date.format('YYYY-MM-DD') === today
                    ? `Hôm nay phòng đang ở trạng thái ${selectedCell.room.housekeepingStatus} và sẵn sàng phục vụ theo quy định vận hành.`
                    : 'Không có thông tin đặt phòng hoặc lệnh bảo trì cho ngày này.'
                }
              />
            )}
          </div>
        )}
      </Drawer>
    );
  });
