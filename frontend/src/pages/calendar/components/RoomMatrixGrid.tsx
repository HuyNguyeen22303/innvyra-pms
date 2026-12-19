import React from 'react';
import { Alert, Badge, Button, Card, Empty, Spin, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import type { MaintenanceBlockItem } from '../../../types/operations.types.ts';
import type { RoomItem, RoomTypeItem } from '../../../types/rooms.types.ts';
import type { StaySummaryItem } from '../../../types/stays.types.ts';
import {
  getRoomMatrixCellStatus,
  type MatrixStayPhase,
  type RoomStayEntry,
} from '../../../utils/roomMatrix.ts';

const { Text } = Typography;

export interface SelectedMatrixCell {
  room: RoomItem;
  date: Dayjs;
  stay?: StaySummaryItem;
  stayPhase?: MatrixStayPhase;
  block?: MaintenanceBlockItem;
}

export interface RoomMatrixGridProps {
  today: string;
  isMd?: boolean;
  isXl?: boolean;
  isError: boolean;
  isPending: boolean;
  filteredCount: number;
  visibleRooms: RoomItem[];
  dateColumns: Dayjs[];
  roomTypeMap: Map<string, RoomTypeItem>;
  roomBlocks: Map<string, MaintenanceBlockItem[]>;
  roomStays: Map<string, RoomStayEntry>;
  onRefresh: () => void;
  onSelectCell: (cell: SelectedMatrixCell) => void;
}

export const RoomMatrixGrid: React.FC<RoomMatrixGridProps> = React.memo(
  ({
    today,
    isMd,
    isXl,
    isError,
    isPending,
    filteredCount,
    visibleRooms,
    dateColumns,
    roomTypeMap,
    roomBlocks,
    roomStays,
    onRefresh,
    onSelectCell,
  }) => (
    <Card
      styles={{ body: { padding: 0 } }}
      style={{
        borderRadius: 8,
        border: '1px solid #e2e8f0',
        overflow: 'hidden',
        marginBottom: 20,
      }}
    >
      {isError ? (
        <Alert
          type="error"
          showIcon
          title="Chưa tải đủ dữ liệu sơ đồ phòng"
          action={<Button onClick={onRefresh}>Thử lại</Button>}
        />
      ) : isPending ? (
        <div style={{ padding: 60, textAlign: 'center' }}>
          <Spin size="large" description="Đang nạp sơ đồ ma trận phòng..." />
        </div>
      ) : filteredCount === 0 ? (
        <Empty
          description="Không có phòng nào phù hợp với bộ lọc."
          style={{ padding: 50 }}
        />
      ) : (
        <div
          className="room-matrix-scroll"
          tabIndex={0}
          role="region"
          aria-label="Sơ đồ phòng theo ngày, cuộn để xem đủ bảy ngày"
          style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              minWidth: 880,
              textAlign: 'left',
            }}
          >
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '2px solid #e2e8f0',
                }}
              >
                <th
                  style={{
                    padding: '12px 16px',
                    width: !isMd ? 120 : !isXl ? 150 : 180,
                    position: 'sticky',
                    left: 0,
                    backgroundColor: '#f8fafc',
                    zIndex: 2,
                    borderRight: '2px solid #e2e8f0',
                  }}
                >
                  <Text strong style={{ color: '#0f172a', fontSize: 13 }}>
                    Phòng / Hạng phòng
                  </Text>
                </th>
                {dateColumns.map((colDate) => {
                  const dateStr = colDate.format('YYYY-MM-DD');
                  const isToday = dateStr === today;
                  const isWeekend = colDate.day() === 0 || colDate.day() === 6;
                  return (
                    <th
                      key={dateStr}
                      style={{
                        padding: '10px 12px',
                        textAlign: 'center',
                        borderRight: '1px solid #e2e8f0',
                        backgroundColor: isToday
                          ? '#e6f7ef'
                          : isWeekend
                            ? '#f1f5f9'
                            : '#f8fafc',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: isToday ? 700 : 600,
                          color: isToday ? '#1b4d3e' : '#475569',
                        }}
                      >
                        {colDate.format('DD/MM')}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: isToday ? '#1b4d3e' : '#64748b',
                        }}
                      >
                        {isToday
                          ? 'Hôm nay'
                          : `Thứ ${colDate.day() === 0 ? 'CN' : colDate.day() + 1}`}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRooms.map((room) => {
                const roomType = roomTypeMap.get(String(room.roomTypeId));
                return (
                  <tr
                    key={room.id}
                    style={{
                      borderBottom: '1px solid #e2e8f0',
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <td
                      style={{
                        padding: '10px 16px',
                        position: 'sticky',
                        left: 0,
                        backgroundColor: '#ffffff',
                        zIndex: 1,
                        borderRight: '2px solid #e2e8f0',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div>
                          <Text
                            strong
                            style={{ fontSize: 14, color: '#1b4d3e' }}
                          >
                            #{room.roomNumber}
                          </Text>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            Tầng {room.floorNumber} •{' '}
                            {roomType?.name || 'Standard'}
                          </div>
                        </div>
                        <Badge
                          status={
                            room.physicalStatus === 'MAINTENANCE'
                              ? 'error'
                              : room.housekeepingStatus === 'READY'
                                ? 'success'
                                : 'warning'
                          }
                        />
                      </div>
                    </td>

                    {dateColumns.map((colDate) => {
                      const dateStr = colDate.format('YYYY-MM-DD');
                      const cell = getRoomMatrixCellStatus({
                        room,
                        dateStr,
                        today,
                        roomBlocks,
                        roomStays,
                      });
                      const isToday = dateStr === today;

                      return (
                        <td
                          key={dateStr}
                          onClick={() =>
                            onSelectCell({
                              room,
                              date: colDate,
                              stay: cell.stay,
                              stayPhase: cell.stayPhase,
                              block: cell.block,
                            })
                          }
                          style={{
                            padding: 6,
                            borderRight: '1px solid #e2e8f0',
                            backgroundColor: isToday ? '#fafafa' : '#ffffff',
                            cursor: 'pointer',
                            verticalAlign: 'top',
                          }}
                        >
                          <div
                            style={{
                              padding: '6px 8px',
                              minHeight: 46,
                              borderRadius: 6,
                              backgroundColor: cell.bgColor,
                              border: `1px solid ${cell.borderColor}`,
                              fontSize: 11,
                              color: cell.color,
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <div
                              style={{
                                fontWeight: 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {cell.label}
                            </div>
                            {cell.code && (
                              <div
                                style={{
                                  fontSize: 10,
                                  color: '#0f2922',
                                  opacity: 0.8,
                                }}
                              >
                                #{cell.code}
                              </div>
                            )}
                            {cell.note && (
                              <div
                                style={{
                                  fontSize: 10,
                                  fontWeight: 600,
                                  color: cell.color,
                                  marginTop: 2,
                                }}
                              >
                                {cell.note}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  ),
);
