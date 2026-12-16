import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openApiDocument } from '../src/config/swagger.js';

const BASELINE_CANONICAL_SHA256 =
  '058f3bfa7015d5928dc2756a49c2072beb2a0225547f75db16487e7537b7baf1';

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalize((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

function collectSchemaRefs(node: unknown, refs: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaRefs(item, refs);
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      refs.add(value);
    } else {
      collectSchemaRefs(value, refs);
    }
  }
}

describe('openApiDocument contract', () => {
  it('matches the baseline canonical JSON contract hash exactly', () => {
    const serialized = JSON.stringify(canonicalize(openApiDocument));
    const hash = createHash('sha256').update(serialized).digest('hex');
    expect(hash).toBe(BASELINE_CANONICAL_SHA256);
  });

  it('exposes complete paths, operations, schemas, and resolves every $ref', () => {
    const paths = Object.entries(openApiDocument.paths);
    const operationCount = paths.reduce(
      (sum, [, methods]) => sum + Object.keys(methods as Record<string, unknown>).length,
      0,
    );
    const schemaNames = new Set(Object.keys(openApiDocument.components.schemas));

    expect(openApiDocument.openapi).toBe('3.0.3');
    expect(openApiDocument.tags).toHaveLength(18);
    expect(paths).toHaveLength(126);
    expect(operationCount).toBe(162);
    expect(schemaNames.size).toBe(133);

    const refs = new Set<string>();
    collectSchemaRefs(openApiDocument, refs);
    expect(refs.size).toBeGreaterThan(0);

    const missing = [...refs].filter((ref) => {
      const prefix = '#/components/schemas/';
      return !ref.startsWith(prefix) || !schemaNames.has(ref.slice(prefix.length));
    });
    expect(missing).toEqual([]);
  });
});
