import type { Response } from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../support/walletApp.ts';
import { expectBalances, expectInvariant, getHistory, getUsers, send, toPaise, transfer, withServer } from './support';

describe('concurrency over a listening server', () => {
  it('lets exactly one of two ₹800 sends through', async () => {
    await withServer(await createTestApp(), async (url) => {
      const results = await Promise.all([
        send(url, transfer('u1', 'u2', 800)),
        send(url, transfer('u1', 'u3', 800)),
      ]);
      expect(results.map((res) => res.status).sort()).toEqual([201, 422]);
      expect(results.find((res) => res.status === 422)?.body.error.code).toBe('INSUFFICIENT_BALANCE');
      const wonByRavi = results[0].status === 201;
      await expectBalances(url, [200, wonByRavi ? 1800 : 1000, wonByRavi ? 1000 : 1800, 1000]);
    });
  });

  it('makes one transfer from 20 parallel requests with one key', async () => {
    await withServer(await createTestApp(), async (url) => {
      const results = await Promise.all(
        Array.from({ length: 20 }, () => send(url, transfer('u1', 'u2', 30), 'shared-key')),
      );
      expect(new Set(results.map((res) => res.status))).toEqual(new Set([201]));
      expect(new Set(results.map((res) => res.text)).size).toBe(1);
      expect(results.filter((res) => res.headers['idempotency-replayed'] === 'true')).toHaveLength(19);
      await expectBalances(url, [970, 1030, 1000, 1000]);
      expect(await getHistory(url, 'u1')).toHaveLength(1);
    });
  });

  it('keeps the total through many mixed parallel transfers', { timeout: 30_000 }, async () => {
    await withServer(await createTestApp(), async (url) => {
      const ids = ['u1', 'u2', 'u3', 'u4', 'u9'];
      const amounts = [0.01, 1.1, 99.99, 333.33, 700, 5000, -5, 1.005, 0];
      const requests = Array.from({ length: 240 }, (_, i) => ({
        body: transfer(ids[i % 5]!, ids[(i * 3 + 1) % 5]!, amounts[(i * 7) % amounts.length]),
        // Every tenth request reuses the key of the one before it.
        key: `mixed-${i % 10 === 9 ? i - 1 : i}`,
      }));
      // 80 at a time: Windows refuses connections once about 200 are waiting to be accepted.
      const results: Response[] = [];
      for (let start = 0; start < requests.length; start += 80) {
        const batch = requests.slice(start, start + 80);
        results.push(...(await Promise.all(batch.map(({ body, key }) => send(url, body, key)))));
      }

      const statuses = new Set(results.map((res) => res.status));
      for (const status of [201, 400, 404, 422]) expect(statuses).toContain(status);

      const paise: Record<string, number> = { u1: 100_000, u2: 100_000, u3: 100_000, u4: 100_000 };
      const transfers = new Map(results.filter((res) => res.status === 201).map((res) => [res.body.id, res.body]));
      for (const { fromUserId, toUserId, amount } of transfers.values()) {
        paise[fromUserId]! -= toPaise(amount);
        paise[toUserId]! += toPaise(amount);
      }
      const users = await getUsers(url);
      expectInvariant(users);
      expect(Object.fromEntries(users.map((user) => [user.id, toPaise(user.balance)]))).toEqual(paise);
    });
  });
});
