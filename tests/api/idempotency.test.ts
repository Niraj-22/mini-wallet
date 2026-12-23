import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorCode } from '@shared/contracts';
import { createWalletApp } from '../../server/src/createWalletApp';
import {
  expectBalances,
  expectError,
  expectReplayOf,
  expectTransfer,
  expectUntouched,
  getHistory,
  send,
  transfer,
} from './support';

let app: Express;
beforeEach(() => {
  app = createWalletApp();
});

const KEY = 'the-key';

describe('idempotency', () => {
  it('replays a success without moving money again', async () => {
    const body = transfer('u1', 'u2', 100.1);
    const first = await send(app, body, KEY);
    expectTransfer(first, body);
    for (let i = 0; i < 3; i++) expectReplayOf(await send(app, body, KEY), first);
    await expectBalances(app, [899.9, 1100.1, 1000, 1000]);
    expect(await getHistory(app, 'u1')).toHaveLength(1);
  });

  const failures: [string, string | object, number, ApiErrorCode][] = [
    ['malformed body', '{oops', 400, 'INVALID_REQUEST'],
    ['oversized body', JSON.stringify({ note: 'x'.repeat(11 * 1024) }), 400, 'INVALID_REQUEST'],
    ['non-object body', '[]', 400, 'INVALID_REQUEST'],
    ['invalid amount', transfer('u1', 'u2', 1.005), 400, 'INVALID_AMOUNT'],
    ['same user', transfer('u1', 'u1', 5), 400, 'SAME_USER'],
    ['unknown user', transfer('u1', 'u9', 5), 404, 'USER_NOT_FOUND'],
    ['insufficient balance', transfer('u1', 'u2', 5000), 422, 'INSUFFICIENT_BALANCE'],
  ];

  it.each(failures)('replays a failure: %s, even when a valid body follows', async (_label, body, status, code) => {
    const first = await send(app, body, KEY);
    expectError(first, status, code);
    expectReplayOf(await send(app, body, KEY), first);
    expectReplayOf(await send(app, transfer('u1', 'u2', 10), KEY), first);
    await expectUntouched(app);
  });

  it.each([
    ['a different transfer', transfer('u3', 'u4', 500)],
    ['a malformed body', '{oops'],
    ['an oversized body', JSON.stringify({ note: 'x'.repeat(11 * 1024) })],
    ['an empty body', ''],
    ['an invalid amount', transfer('u1', 'u2', -5)],
  ])('replays the first success when the key returns with %s', async (_label, body) => {
    const first = await send(app, transfer('u1', 'u2', 10), KEY);
    expect(first.status).toBe(201);
    expectReplayOf(await send(app, body, KEY), first);
    await expectBalances(app, [990, 1010, 1000, 1000]);
  });

  it('replays the first success when the key returns with a non-JSON body', async () => {
    const first = await send(app, transfer('u1', 'u2', 10), KEY);
    expect(first.status).toBe(201);
    expectReplayOf(await send(app, 'hello', KEY, 'text/plain'), first);
    await expectBalances(app, [990, 1010, 1000, 1000]);
  });

  it('keeps an insufficient-balance failure final after the sender receives money', async () => {
    const body = transfer('u1', 'u2', 1500);
    const first = await send(app, body, KEY);
    expectError(first, 422, 'INSUFFICIENT_BALANCE');
    expect((await send(app, transfer('u3', 'u1', 600))).status).toBe(201);
    expectReplayOf(await send(app, body, KEY), first);
    await expectBalances(app, [1600, 1000, 400, 1000]);

    expect((await send(app, body, 'a-new-key')).status).toBe(201);
    await expectBalances(app, [100, 2500, 400, 1000]);
  });

  it.each([null, '', '  '])('does not remember a missing or blank key (%j)', async (key) => {
    const body = transfer('u1', 'u2', 10);
    for (let i = 0; i < 2; i++) {
      const res = await send(app, body, key);
      expectError(res, 400, 'MISSING_IDEMPOTENCY_KEY');
      expect(res.headers['idempotency-replayed']).toBeUndefined();
    }
    await expectUntouched(app);
  });

  it('treats identical bodies with different keys as separate transfers', async () => {
    const body = transfer('u1', 'u2', 10);
    const [a, b] = [await send(app, body, 'a'), await send(app, body, 'b')];
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.id).not.toBe(b.body.id);
    await expectBalances(app, [980, 1020, 1000, 1000]);
  });

  it.each(['__proto__', 'constructor'])('handles the key %s like any other', async (key) => {
    const first = await send(app, transfer('u1', 'u2', 10), key);
    expect(first.status).toBe(201);
    expectReplayOf(await send(app, transfer('u1', 'u2', 10), key), first);
    await expectBalances(app, [990, 1010, 1000, 1000]);
  });
});
