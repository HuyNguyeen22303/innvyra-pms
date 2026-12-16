import { formatFolioMoney } from './folioSettlement.ts';

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
});

/**
 * Formats a monetary value (decimal string or finite number) as VND while
 * preserving exact BigInt precision for decimal strings (including values
 * above Number.MAX_SAFE_INTEGER). Returns `fallback` (default `'-'`) when
 * the value is missing or invalid.
 */
export function formatVnd(
  value: string | number | undefined | null,
  fallback = '-',
): string {
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? `${value.toLocaleString('vi-VN')}\u00A0₫`
      : fallback;
  }
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(trimmed)) return fallback;
  return formatFolioMoney(trimmed).replace(' ₫', '\u00A0₫');
}

/**
 * Formats a VND currency amount for standard UI displays, defaulting to `'0 ₫'`
 * when the input is null, undefined, empty, or non-numeric.
 */
export function formatVndCurrency(
  amount: string | number | undefined | null,
): string {
  if (amount === null || amount === undefined || amount === '') {
    return '0 ₫';
  }
  if (typeof amount === 'string') {
    const trimmed = amount.trim();
    if (/^-?\d+(?:\.\d{1,2})?$/.test(trimmed)) {
      return formatFolioMoney(trimmed).replace(' ₫', '\u00A0₫');
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? VND_FORMATTER.format(parsed) : '0 ₫';
  }
  return Number.isFinite(amount) ? VND_FORMATTER.format(amount) : '0 ₫';
}
