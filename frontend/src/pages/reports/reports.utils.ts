import { moneyCentsToDecimal, parseMoneyCents } from '../../utils/folioSettlement.ts';
import { formatVnd } from '../../utils/currency.ts';

export { formatVnd };

export const sumReportMoney = (...values: (string | null | undefined)[]) =>
  values.reduce((sum, value) => sum + parseMoneyCents(value ?? '0'), 0n);

export const formatReportTotal = (...values: (string | null | undefined)[]) =>
  formatVnd(moneyCentsToDecimal(sumReportMoney(...values)));

export function divideReportMoney(cents: bigint, count: number) {
  if (!count) return null;
  const divisor = BigInt(count);
  const absolute = cents < 0n ? -cents : cents;
  const rounded = (absolute + divisor / 2n) / divisor;
  return moneyCentsToDecimal(cents < 0n ? -rounded : rounded);
}
