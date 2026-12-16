import type { HousekeepingPriority } from '../../types/operations.types.ts';

export const HOUSEKEEPING_PRIORITY_OPTIONS: Array<{
  value: HousekeepingPriority;
  label: string;
}> = [
  {
    value: 'URGENT',
    label: '🔴 Khẩn cấp (Ưu tiên khách check-in sớm)',
  },
  { value: 'HIGH', label: '🟠 Ưu tiên cao' },
  { value: 'NORMAL', label: '🔵 Bình thường' },
  { value: 'LOW', label: '⚪ Ưu tiên thấp' },
];
