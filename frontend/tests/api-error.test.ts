import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getApiErrorCode,
  getApiErrorMessage,
  getApiErrorStatus,
} from '../src/utils/apiError.ts';

test('getApiErrorMessage formats nested validation details when present', () => {
  const err = {
    response: {
      status: 422,
      data: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [
            { path: 'amount', message: 'must be positive' },
            { message: 'invalid currency' },
          ],
        },
      },
    },
  };
  assert.equal(
    getApiErrorMessage(err, 'Fallback error'),
    'amount: must be positive; invalid currency',
  );
  assert.equal(getApiErrorCode(err), 'VALIDATION_ERROR');
  assert.equal(getApiErrorStatus(err), 422);
});

test('getApiErrorMessage falls back through error.message, data.message, and fallback', () => {
  assert.equal(
    getApiErrorMessage({ response: { data: { error: { message: 'Folio is closed' } } } }, 'Fallback'),
    'Folio is closed',
  );
  assert.equal(
    getApiErrorMessage({ response: { data: { message: 'Top-level error' } } }, 'Fallback'),
    'Top-level error',
  );
  assert.equal(getApiErrorMessage(new Error('Network'), 'Fallback'), 'Fallback');
  assert.equal(getApiErrorMessage(null, 'Fallback'), 'Fallback');
  assert.equal(getApiErrorCode(undefined), undefined);
  assert.equal(getApiErrorStatus('boom'), undefined);
});
