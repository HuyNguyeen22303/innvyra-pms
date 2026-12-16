import type {
  MaintenanceBlockStatus,
  MaintenancePriority,
  MaintenanceTicketStatus,
} from '../../types/operations.types.ts';

export const TICKET_STATUS_FILTER_OPTIONS: Array<{
  value: MaintenanceTicketStatus | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả trạng thái phiếu' },
  { value: 'OPEN', label: '🔴 Mới báo cáo' },
  { value: 'ASSIGNED', label: '🟠 Đã phân công' },
  { value: 'IN_PROGRESS', label: '🔵 Đang sửa chữa' },
  { value: 'RESOLVED', label: '🟣 Đã sửa xong' },
  { value: 'CLOSED', label: '🟢 Đã nghiệm thu' },
  { value: 'CANCELLED', label: '⚪ Đã hủy' },
];

export const TICKET_PRIORITY_FILTER_OPTIONS: Array<{
  value: MaintenancePriority | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả mức độ ưu tiên' },
  { value: 'CRITICAL', label: '🔴 Khẩn cấp' },
  { value: 'HIGH', label: '🟠 Ưu tiên cao' },
  { value: 'NORMAL', label: '🔵 Bình thường' },
  { value: 'LOW', label: '⚪ Thấp' },
];

export const TICKET_PRIORITY_CREATE_OPTIONS: Array<{
  value: MaintenancePriority;
  label: string;
}> = [
  {
    value: 'CRITICAL',
    label: '🔴 Khẩn cấp (Cháy chập, ngập nước, sự cố nghiêm trọng)',
  },
  {
    value: 'HIGH',
    label: '🟠 Ưu tiên cao (Khách đang ở phòng phản ánh)',
  },
  {
    value: 'NORMAL',
    label: '🔵 Bình thường (Bảo dưỡng định kỳ)',
  },
  { value: 'LOW', label: '⚪ Thấp (Vết trầy xước nhẹ)' },
];

export const BLOCK_STATUS_FILTER_OPTIONS: Array<{
  value: MaintenanceBlockStatus | 'ALL';
  label: string;
}> = [
  { value: 'ALL', label: 'Tất cả lệnh khóa' },
  { value: 'ACTIVE', label: '🔴 Đang khóa kỹ thuật' },
  { value: 'SCHEDULED', label: '🟠 Đã lên lịch tương lai' },
  { value: 'RELEASED', label: '🟢 Đã mở khóa an toàn' },
  { value: 'CANCELLED', label: '⚪ Đã hủy' },
];
