import type { ReactNode } from 'react';
import { CheckCircleOutlined, LoginOutlined, LogoutOutlined, ToolOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Empty, Spin, Typography } from 'antd';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardReport, ReservationSeriesItem } from '../../types/reports.types.ts';
import type { StaySummaryItem } from '../../types/stays.types.ts';
import { buildRoomSchedulePoints, computeRoomScheduleScale } from '../../utils/roomSchedule.ts';
import './frontDeskOverview.css';

const { Title, Text } = Typography;

type TodayTasksProps = {
  date: string;
  snapshot?: DashboardReport;
  snapshotPending: boolean;
  snapshotFailed: boolean;
  stays: StaySummaryItem[];
  stayTotal?: number;
  staysFailed: boolean;
  onRetrySnapshot: () => void;
  onRetryStays: () => void;
  schedule?: ReactNode;
};

export function TodayTasks({
  date, snapshot, snapshotPending, snapshotFailed, stays, stayTotal, staysFailed,
  onRetrySnapshot, onRetryStays, schedule,
}: TodayTasksProps) {
  const metrics = [
    { label: 'Chờ nhận phòng', tone: 'arrivals', count: snapshot?.reservations.expectedArrivals, icon: <LoginOutlined /> },
    { label: 'Đến hạn trả', tone: 'departures', count: stayTotal, icon: <LogoutOutlined /> },
    { label: 'Cần dọn', tone: 'dirty', count: snapshot?.rooms?.dirty, icon: <ToolOutlined /> },
    { label: 'Sẵn sàng', tone: 'ready', count: snapshot?.rooms?.ready, icon: <CheckCircleOutlined /> },
  ];
  const dueStaysUrl = `/stays?scheduledCheckOutDate=${date}`;

  return (
    <section className="front-desk-section" aria-labelledby="front-desk-today">
      <div className="front-desk-heading">
        <Title id="front-desk-today" level={4}>Việc cần xử lý hôm nay</Title>
        <Text type="secondary"><time dateTime={date}>{dayjs(date).format('DD/MM/YYYY')}</time></Text>
      </div>
      <dl className="front-desk-metrics" aria-busy={snapshotPending || (stayTotal === undefined && !staysFailed)}>
        {metrics.map(({ label, tone, count, icon }) => (
          <div key={label} className={`front-desk-metric front-desk-metric--${tone}`}>
            <dt><span aria-hidden="true">{icon}</span>{label}</dt>
            <dd>
              <strong>{count ?? '—'}</strong>
              <Text type="secondary">{count === undefined ? 'Chưa có số liệu' : 'phòng'}</Text>
            </dd>
          </div>
        ))}
      </dl>
      {snapshotFailed && (
        <Alert
          type="error"
          showIcon
          title="Chưa tải được số liệu vận hành hôm nay"
          action={<Button size="small" onClick={onRetrySnapshot}>Thử lại</Button>}
        />
      )}
      <div className="front-desk-split-grid">
        <Card size="small" className="front-desk-panel">
          <div className="front-desk-card-heading">
            <Title level={5}>Đến hạn trả hôm nay</Title>
            {stayTotal !== undefined && stayTotal > stays.length && (
              <Link to={dueStaysUrl}>Xem tất cả ({stayTotal})</Link>
            )}
          </div>
          {staysFailed ? (
            <Alert
              type="error"
              showIcon
              title="Chưa tải được danh sách trả phòng"
              action={<Button size="small" onClick={onRetryStays}>Thử lại</Button>}
            />
          ) : stayTotal === undefined ? (
            <div className="front-desk-loading"><Spin size="small" description="Đang tải danh sách trả phòng" /></div>
          ) : stays.length === 0 ? (
            <div className="front-desk-empty">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có phòng đang ở đến hạn trả hôm nay." />
            </div>
          ) : (
            <ul className="front-desk-stays">
              {stays.map((stay) => (
                <li key={stay.stayId}>
                  <Text strong className="front-desk-room">Phòng {stay.room.roomNumber}</Text>
                  <span>{stay.bookerGuest?.fullName || 'Khách lưu trú'}</span>
                  <Link
                    to={`${dueStaysUrl}&stayId=${stay.stayId}`}
                    aria-label={`Mở lưu trú phòng ${stay.room.roomNumber}`}
                  >
                    Mở lưu trú
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {schedule}
      </div>
    </section>
  );
}

const scheduleSeries = [
  { metric: 'expectedArrivals', label: 'Dự kiến nhận', tone: 'arrivals' },
  { metric: 'expectedDepartures', label: 'Dự kiến trả', tone: 'departures' },
] as const;

export function RoomSchedule({ todayDate, days, series, failed, onRetry }: {
  todayDate: string;
  days?: number;
  series?: ReservationSeriesItem[];
  failed: boolean;
  onRetry: () => void;
}) {
  const points = series ? buildRoomSchedulePoints(series, todayDate) : [];
  const scale = computeRoomScheduleScale(points);
  const pointByDate = new Map(points.map((point) => [point.date, point]));

  return (
    <Card
      size="small"
      className="front-desk-panel front-desk-schedule-card"
      role="region"
      aria-labelledby="front-desk-schedule"
    >
      <div className="front-desk-card-heading">
        <div>
          <Title id="front-desk-schedule" level={5}>Lịch nhận và trả phòng</Title>
          {days && <Text type="secondary" className="front-desk-subtitle">{days} ngày tới</Text>}
        </div>
        {series && !failed && (
          <div className="front-desk-legend" aria-hidden="true">
            {scheduleSeries.map(({ label, tone }) => (
              <span key={tone} className={`front-desk-legend--${tone}`}>{label}</span>
            ))}
          </div>
        )}
      </div>
      {failed ? (
        <Alert
          type="error"
          showIcon
          title="Chưa tải được lịch nhận và trả phòng"
          action={<Button size="small" onClick={onRetry}>Thử lại</Button>}
        />
      ) : !series ? (
        <div className="front-desk-loading"><Spin size="small" description="Đang tải lịch nhận và trả phòng" /></div>
      ) : series.length === 0 ? (
        <div className="front-desk-empty">
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu lịch phòng cho kỳ này." />
        </div>
      ) : (
        <div className="front-desk-chart">
          <BarChart
            className="front-desk-chart-plot"
            style={{ width: '100%', height: 'var(--front-desk-chart-height)' }}
            responsive
            accessibilityLayer
            title="Lịch nhận và trả phòng"
            desc="Biểu đồ số phòng dự kiến nhận và trả theo từng ngày."
            data={points}
            barGap={4}
            barCategoryGap="28%"
            margin={{ top: 10, right: 8, bottom: 2, left: -12 }}
          >
            <CartesianGrid vertical={false} stroke="#e6eeea" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              interval={0}
              axisLine={{ stroke: '#dce5e0' }}
              tickLine={false}
              tickMargin={6}
              tick={(tickProps) => {
                const point = pointByDate.get(String(tickProps.payload?.value ?? ''));
                const labelText = point?.axisLabel ?? String(tickProps.payload?.value ?? '');
                return (
                  <text
                    x={Number(tickProps.x ?? 0)}
                    y={Number(tickProps.y ?? 0)}
                    dy="0.71em"
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={point?.isToday ? 700 : 500}
                    fill={point?.isToday ? '#1b4d3e' : '#64748b'}
                  >
                    {labelText}
                  </text>
                );
              }}
            />
            <YAxis
              width={36}
              domain={[0, scale.maxValue]}
              ticks={scale.ticks}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748b', fontSize: 11 }}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: '#f1f5f2' }}
              content={({ active, label }) => {
                const point = active ? pointByDate.get(String(label ?? '')) : undefined;
                if (!point) return null;
                return (
                  <div className="front-desk-tooltip" role="status">
                    <strong>{point.isToday ? `Hôm nay · ${point.fullDate}` : point.fullDate}</strong>
                    <dl>
                      <div>
                        <dt>
                          <span className="front-desk-tooltip-dot front-desk-tooltip-dot--arrivals" aria-hidden="true" />
                          Dự kiến nhận
                        </dt>
                        <dd>{point.expectedArrivals} phòng</dd>
                      </div>
                      <div>
                        <dt>
                          <span className="front-desk-tooltip-dot front-desk-tooltip-dot--departures" aria-hidden="true" />
                          Dự kiến trả
                        </dt>
                        <dd>{point.expectedDepartures} phòng</dd>
                      </div>
                    </dl>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="expectedArrivals"
              name="Dự kiến nhận"
              fill="#1b6750"
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
              isAnimationActive={false}
            />
            <Bar
              dataKey="expectedDepartures"
              name="Dự kiến trả"
              fill="#d97706"
              radius={[4, 4, 0, 0]}
              maxBarSize={18}
              isAnimationActive={false}
            />
          </BarChart>
        </div>
      )}
    </Card>
  );
}
