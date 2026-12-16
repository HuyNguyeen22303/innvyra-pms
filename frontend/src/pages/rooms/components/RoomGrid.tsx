import React, { useMemo } from 'react';
import { Card, Col, Row, Tag, Typography } from 'antd';
import type { RoomItem } from '../../../types/rooms.types.ts';

const { Text } = Typography;

export interface RoomGridProps {
  rooms: RoomItem[];
  onOpenQuickStatus: (room: RoomItem) => void;
}

export const RoomGrid: React.FC<RoomGridProps> = React.memo(
  ({ rooms, onOpenQuickStatus }) => {
    const floors = useMemo(
      () =>
        Array.from(new Set(rooms.map((r) => r.floorNumber))).sort(
          (a, b) => a - b,
        ),
      [rooms],
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {floors.map((floor) => {
          const floorRooms = rooms.filter((r) => r.floorNumber === floor);
          return (
            <div key={floor}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <Text strong style={{ fontSize: 15, color: '#0f172a' }}>
                  Tầng {floor}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  ({floorRooms.length} phòng)
                </Text>
                <div style={{ height: 1, backgroundColor: '#e2e8f0', flex: 1 }} />
              </div>

              <Row gutter={[14, 14]}>
                {floorRooms.map((room) => {
                  const isOccupied = room.occupancyStatus === 'OCCUPIED';
                  const isMaintenance = room.physicalStatus === 'MAINTENANCE';

                  let borderColor = '#cbd5e1';
                  let bgColor = '#ffffff';

                  if (isMaintenance) {
                    borderColor = '#f59e0b';
                    bgColor = '#fffbeb';
                  } else if (isOccupied) {
                    borderColor = '#38bdf8';
                    bgColor = '#f0f9ff';
                  } else if (room.housekeepingStatus === 'DIRTY') {
                    borderColor = '#fb7185';
                    bgColor = '#fff1f2';
                  }

                  return (
                    <Col xs={12} sm={8} md={6} lg={4} key={room.id}>
                      <Card
                        variant="outlined"
                        hoverable
                        onClick={() => onOpenQuickStatus(room)}
                        style={{
                          borderRadius: 10,
                          borderColor,
                          backgroundColor: bgColor,
                          boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
                          transition: 'all 0.2s',
                        }}
                        styles={{ body: { padding: '14px 14px' } }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 4,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              color: '#64748b',
                              fontWeight: 600,
                            }}
                          >
                            Tầng {room.floorNumber}
                          </span>
                          {isOccupied && (
                            <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>
                              ĐANG Ở
                            </Tag>
                          )}
                          {isMaintenance && (
                            <Tag
                              color="warning"
                              style={{ fontSize: 10, margin: 0 }}
                            >
                              BẢO TRÌ
                            </Tag>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: 22,
                            fontWeight: 800,
                            color: '#0f172a',
                            lineHeight: 1.1,
                          }}
                        >
                          {room.roomNumber}
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            color: '#334155',
                            marginTop: 4,
                            fontWeight: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {room.roomType?.name}
                        </div>

                        <div
                          style={{
                            marginTop: 12,
                            paddingTop: 8,
                            borderTop: '1px solid rgba(0,0,0,0.06)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 600 }}>
                            {room.housekeepingStatus === 'READY' && (
                              <span style={{ color: '#16a34a' }}>● Sẵn sàng</span>
                            )}
                            {room.housekeepingStatus === 'DIRTY' && (
                              <span style={{ color: '#dc2626' }}>● Chờ dọn</span>
                            )}
                            {room.housekeepingStatus === 'CLEANING' && (
                              <span style={{ color: '#0284c7' }}>● Đang dọn</span>
                            )}
                            {room.housekeepingStatus === 'INSPECTION' && (
                              <span style={{ color: '#9333ea' }}>● Kiểm tra</span>
                            )}
                          </span>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            {room.isActive ? 'Mở bán' : 'Khóa'}
                          </span>
                        </div>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            </div>
          );
        })}
      </div>
    );
  },
);
