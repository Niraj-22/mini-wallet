import type { AddressInfo } from 'node:net';
import { createServer } from 'node:http';
import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { expect } from 'vitest';
import {
  API_ROUTES,
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENCY_REPLAYED_HEADER,
  type ApiErrorCode,
  type TransactionDto,
  type TransferDto,
  type UserDto,
} from '@shared/contracts';

type Target = Express | string;

let keyCounter = 0;
export const newKey = () => `test-key-${++keyCounter}`;

export const toPaise = (rupees: number) => Math.round(rupees * 100);

export const transfer = (fromUserId: string, toUserId: string, amount: unknown) => ({
  fromUserId,
  toUserId,
  amount,
});

/** Posts a transfer. A string body is sent byte for byte, so it can be invalid JSON. */
export function send(target: Target, body: string | object, key: string | null = newKey(), contentType = 'application/json') {
  const pending = request(target).post(API_ROUTES.transfers).set('Content-Type', contentType);
  if (key !== null) pending.set(IDEMPOTENCY_KEY_HEADER, key);
  return pending.send(typeof body === 'string' ? body : JSON.stringify(body));
}

export async function getUsers(target: Target): Promise<UserDto[]> {
  const res = await request(target).get(API_ROUTES.users).expect(200);
  return res.body as UserDto[];
}

export async function getHistory(target: Target, userId: string): Promise<TransactionDto[]> {
  const res = await request(target).get(API_ROUTES.transactions(userId)).expect(200);
  return res.body as TransactionDto[];
}

/** Asserts every balance (u1..u4, in rupees) and the invariant: total ₹4,000.00, none negative. */
export async function expectBalances(target: Target, expected: [number, number, number, number]) {
  const users = await getUsers(target);
  expect(Object.fromEntries(users.map((user) => [user.id, user.balance]))).toEqual({
    u1: expected[0],
    u2: expected[1],
    u3: expected[2],
    u4: expected[3],
  });
  expectInvariant(users);
}

export function expectInvariant(users: UserDto[]) {
  expect(users.reduce((sum, user) => sum + toPaise(user.balance), 0)).toBe(400_000);
  for (const user of users) expect(user.balance).toBeGreaterThanOrEqual(0);
}

export const expectUntouched = (target: Target) => expectBalances(target, [1000, 1000, 1000, 1000]);

export function expectError(res: Response, status: number, code: ApiErrorCode) {
  expect({ status: res.status, body: res.body }).toEqual({
    status,
    body: { error: { code, message: expect.any(String) } },
  });
  expect(res.body.error.message.trim()).not.toBe('');
  expectSafeJson(res);
}

/** The response is JSON and leaks no internals. */
export function expectSafeJson(res: Response) {
  expect(res.headers['content-type']).toMatch(/application\/json/);
  expect(res.text).not.toMatch(/node_modules|"stack"|\.[cm]?[jt]s:\d+|\n\s+at |\\n\s+at /);
}

export function expectTransfer(res: Response, body: object) {
  expect({ status: res.status, body: res.body }).toEqual({
    status: 201,
    body: { ...body, id: expect.any(String), createdAt: expect.any(String) },
  });
  const created = res.body as TransferDto;
  expect(created.id).not.toBe('');
  expect(new Date(created.createdAt).toISOString()).toBe(created.createdAt);
}

export function expectReplayOf(replay: Response, first: Response) {
  expect(first.headers[IDEMPOTENCY_REPLAYED_HEADER.toLowerCase()]).toBeUndefined();
  expect(replay.status).toBe(first.status);
  expect(replay.body).toEqual(first.body);
  expect(replay.headers[IDEMPOTENCY_REPLAYED_HEADER.toLowerCase()]).toBe('true');
}

/** Runs `use` against a real listening server, which is always closed afterwards. */
export async function withServer(app: Express, use: (url: string) => Promise<void>) {
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    const closed = new Promise<void>((resolve) => server.close(() => resolve()));
    server.closeAllConnections();
    await closed;
  }
}
