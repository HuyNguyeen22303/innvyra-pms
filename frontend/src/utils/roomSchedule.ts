import type { ReservationSeriesItem } from '../types/reports.types.ts';

export interface RoomSchedulePoint {
  date: string;
  shortDate: string;
  fullDate: string;
  axisLabel: string;
  isToday: boolean;
  expectedArrivals: number;
  expectedDepartures: number;
}

function formatDateLabels(dateStr: string): { key: string; shortDate: string; fullDate: string } {
  const key = dateStr.slice(0, 10);
  const parts = key.split('-');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { key, shortDate: key, fullDate: key };
  }
  const [year, month, day] = parts;
  return {
    key,
    shortDate: `${day}/${month}`,
    fullDate: `${day}/${month}/${year}`,
  };
}

/**
 * Transform daily reservation series entries into display-ready chart points,
 * labelling `todayDate` as `"Hôm nay"` on the compact schedule axis.
 */
export function buildRoomSchedulePoints(
  series: readonly Pick<ReservationSeriesItem, 'date' | 'expectedArrivals' | 'expectedDepartures'>[],
  todayDate: string,
): RoomSchedulePoint[] {
  const todayKey = todayDate.slice(0, 10);
  return series.map((item) => {
    const { key, shortDate, fullDate } = formatDateLabels(item.date);
    const isToday = key === todayKey;
    return {
      date: item.date,
      shortDate,
      fullDate,
      axisLabel: isToday ? 'Hôm nay' : shortDate,
      isToday,
      expectedArrivals: item.expectedArrivals,
      expectedDepartures: item.expectedDepartures,
    };
  });
}

/**
 * Compute 5 evenly spaced non-fractional Y-axis ticks `[0, step, ..., maxValue]`
 * so room counts never produce duplicate or decimal axis labels.
 */
export function computeRoomScheduleScale(
  points: readonly Pick<RoomSchedulePoint, 'expectedArrivals' | 'expectedDepartures'>[],
): { maxValue: number; ticks: number[] } {
  const rawMax = Math.max(
    0,
    ...points.flatMap((point) => [
      Math.max(0, point.expectedArrivals),
      Math.max(0, point.expectedDepartures),
    ]),
  );
  if (rawMax <= 4) {
    return { maxValue: 4, ticks: [0, 1, 2, 3, 4] };
  }
  const step = Math.ceil((rawMax * 1.15) / 4);
  const maxValue = step * 4;
  return {
    maxValue,
    ticks: [0, step, step * 2, step * 3, maxValue],
  };
}
