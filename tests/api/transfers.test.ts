import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorCode } from '@shared/contracts';
import { createWalletApp } from '../../server/src/createWalletApp';
import {
  expectBalances,
  expectError,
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

async function expectNothingMoved() {
  await expectUntouched(app);
  for (const id of ['u1', 'u2', 'u3', 'u4']) expect(await getHistory(app, id)).toEqual([]);
}

describe('POST /api/transfers: success', () => {
  it('moves money and returns the transfer', async () => {
    const body = transfer('u1', 'u2', 250);
    expectTransfer(await send(app, body), body);
    await expectBalances(app, [750, 1250, 1000, 1000]);
  });

  it.each([
    [0.01, 999.99, 1000.01],
    [1.1, 998.9, 1001.1],
    [100.1, 899.9, 1100.1],
    [1000, 0, 2000],
  ])('accepts %d', async (amount, sender, receiver) => {
    const body = transfer('u1', 'u2', amount);
    expectTransfer(await send(app, body), body);
    await expectBalances(app, [sender, receiver, 1000, 1000]);
  });

  it('accepts 100.10 written with a trailing zero', async () => {
    const res = await send(app, '{"fromUserId":"u1","toUserId":"u2","amount":100.10}');
    expectTransfer(res, transfer('u1', 'u2', 100.1));
    await expectBalances(app, [899.9, 1100.1, 1000, 1000]);
  });

  it('builds up no rounding error over many small transfers', async () => {
    for (let i = 0; i < 30; i++) expect((await send(app, transfer('u1', 'u2', 0.1))).status).toBe(201);
    await expectBalances(app, [997, 1003, 1000, 1000]);
  });

  it('can empty an account paise by paise, and then no further', async () => {
    expect((await send(app, transfer('u1', 'u2', 999.99))).status).toBe(201);
    expect((await send(app, transfer('u1', 'u2', 0.01))).status).toBe(201);
    expectError(await send(app, transfer('u1', 'u2', 0.01)), 422, 'INSUFFICIENT_BALANCE');
    await expectBalances(app, [0, 2000, 1000, 1000]);
  });
});

describe('POST /api/transfers: invalid amounts', () => {
  it.each(['"100"', 'null', 'true', '0', '-0', '-5', '1.005', '0.001', '1e999', '-1e999', '[]', '{}', '""'])(
    'rejects %s',
    async (amount) => {
      const res = await send(app, `{"fromUserId":"u1","toUserId":"u2","amount":${amount}}`);
      expectError(res, 400, 'INVALID_AMOUNT');
      await expectNothingMoved();
    },
  );

  it('rejects a missing amount', async () => {
    expectError(await send(app, { fromUserId: 'u1', toUserId: 'u2' }), 400, 'INVALID_AMOUNT');
    await expectNothingMoved();
  });

  it.each(['1e20', '1000.01'])('treats %s as valid but unaffordable', async (amount) => {
    const res = await send(app, `{"fromUserId":"u1","toUserId":"u2","amount":${amount}}`);
    expectError(res, 422, 'INSUFFICIENT_BALANCE');
    await expectNothingMoved();
  });
});

describe('POST /api/transfers: invalid requests', () => {
  it.each([
    ['malformed JSON', '{"fromUserId":"u1",'],
    ['an empty body', ''],
    ['an array', '[]'],
    ['null', 'null'],
    ['a string', '"hello"'],
    ['a number', '42'],
    ['missing user ids', '{"amount":10}'],
    ['a numeric sender', '{"fromUserId":1,"toUserId":"u2","amount":10}'],
    ['a null receiver', '{"fromUserId":"u1","toUserId":null,"amount":10}'],
    ['an array as sender', '{"fromUserId":["u1"],"toUserId":"u2","amount":10}'],
    ['more than 10 KB', JSON.stringify({ ...transfer('u1', 'u2', 10), note: 'x'.repeat(11 * 1024) })],
  ])('rejects %s', async (_label, body) => {
    expectError(await send(app, body), 400, 'INVALID_REQUEST');
    await expectNothingMoved();
  });

  it('rejects a body that is not JSON', async () => {
    expectError(await send(app, 'hello', undefined, 'text/plain'), 400, 'INVALID_REQUEST');
    await expectNothingMoved();
  });

  it('rejects sending to yourself', async () => {
    expectError(await send(app, transfer('u1', 'u1', 10)), 400, 'SAME_USER');
    await expectNothingMoved();
  });

  it.each([
    ['u9', 'u2'],
    ['u1', 'u9'],
    ['__proto__', 'u2'],
    ['u1', '__proto__'],
    ['constructor', 'u2'],
    ['u1', 'toString'],
  ])('rejects unknown users: %s to %s', async (from, to) => {
    expectError(await send(app, transfer(from, to, 10)), 404, 'USER_NOT_FOUND');
    await expectNothingMoved();
  });
});

describe('POST /api/transfers: first failing check wins', () => {
  const cases: [string, string, string | null, number, ApiErrorCode][] = [
    ['missing key before malformed body', '{oops', null, 400, 'MISSING_IDEMPOTENCY_KEY'],
    ['blank key before malformed body', '{oops', '   ', 400, 'MISSING_IDEMPOTENCY_KEY'],
    ['empty key before valid body', JSON.stringify(transfer('u1', 'u2', 10)), '', 400, 'MISSING_IDEMPOTENCY_KEY'],
    ['missing key before oversized body', `"${'x'.repeat(11 * 1024)}"`, null, 400, 'MISSING_IDEMPOTENCY_KEY'],
    ['user id type before amount', '{"fromUserId":1,"toUserId":"u2","amount":-5}', 'k', 400, 'INVALID_REQUEST'],
    ['amount before same user', JSON.stringify(transfer('u1', 'u1', 0)), 'k', 400, 'INVALID_AMOUNT'],
    ['amount before unknown user', JSON.stringify(transfer('u9', 'u2', 0)), 'k', 400, 'INVALID_AMOUNT'],
    ['same user before unknown user', JSON.stringify(transfer('u9', 'u9', 10)), 'k', 400, 'SAME_USER'],
    ['same user before balance', JSON.stringify(transfer('u1', 'u1', 5000)), 'k', 400, 'SAME_USER'],
    ['unknown receiver before balance', JSON.stringify(transfer('u1', 'u9', 5000)), 'k', 404, 'USER_NOT_FOUND'],
  ];

  it.each(cases)('%s', async (_label, body, key, status, code) => {
    expectError(await send(app, body, key), status, code);
    await expectNothingMoved();
  });
});
