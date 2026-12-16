import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatVnd, formatVndCurrency } from '../src/utils/currency.ts';

test('formatVnd preserves BigInt precision for decimal strings and handles invalid values', () => {
  assert.equal(formatVnd('9007199254740993.00'), '9.007.199.254.740.993\u00A0₫');
  assert.equal(formatVnd('125000.50'), '125.000,50\u00A0₫');
  assert.equal(formatVnd(-50000), '-50.000\u00A0₫');
  assert.equal(formatVnd(undefined), '-');
  assert.equal(formatVnd(null, '0 ₫'), '0 ₫');
  assert.equal(formatVnd('invalid'), '-');
  assert.equal(formatVnd(Number.NaN), '-');
});

test('formatVndCurrency formats valid amounts and defaults empty/invalid inputs to 0 ₫', () => {
  assert.equal(formatVndCurrency('500000.00'), '500.000\u00A0₫');
  assert.equal(formatVndCurrency(1200000), '1.200.000\u00A0₫');
  assert.equal(formatVndCurrency(0), '0\u00A0₫');
  assert.equal(formatVndCurrency(''), '0 ₫');
  assert.equal(formatVndCurrency(undefined), '0 ₫');
  assert.equal(formatVndCurrency(null), '0 ₫');
  assert.equal(formatVndCurrency('not-a-number'), '0 ₫');
});
