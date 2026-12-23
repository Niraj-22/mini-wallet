import { afterEach, expect, it, vi } from 'vitest';
import { createIdempotencyKey } from '../../client/src/features/transfer/idempotencyKey';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

it('creates a new key each time', () => {
  expect(createIdempotencyKey()).toMatch(UUID_V4);
  expect(createIdempotencyKey()).not.toBe(createIdempotencyKey());
});

it('still works on non-secure origins, where randomUUID is missing', () => {
  const { crypto } = globalThis;
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  expect(createIdempotencyKey()).toMatch(UUID_V4);
  expect(createIdempotencyKey()).not.toBe(createIdempotencyKey());
});
