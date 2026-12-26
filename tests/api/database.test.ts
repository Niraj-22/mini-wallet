import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWalletApp } from '../../server/src/createWalletApp';
import { migrate } from '../../server/src/infrastructure/postgres/migrate';
import { resetWallet } from '../../server/src/infrastructure/postgres/resetWallet';
import { createSeededDatabase, openPool } from '../support/walletApp';
import {
  expectBalances,
  expectError,
  expectInvariant,
  expectReplayOf,
  expectUntouched,
  getHistory,
  getUsers,
  send,
  transfer,
  withServer,
} from './support';

const transfersPerMinute = 1_000_000;
const appOn = (url: string) => createWalletApp({ pool: openPool(url), transfersPerMinute });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('after a restart', () => {
  it('keeps balances, history and used keys', async () => {
    const { url } = await createSeededDatabase();
    const before = appOn(url);
    const first = await send(before, transfer('u1', 'u2', 250), 'k');
    const refused = await send(before, transfer('u1', 'u2', 5000), 'refused');

    const after = appOn(url);
    await migrate(openPool(url));
    await expectBalances(after, [750, 1250, 1000, 1000]);
    expect(await getHistory(after, 'u1')).toEqual([{ ...first.body, type: 'sent' }]);
    const replay = await send(after, transfer('u1', 'u2', 250), 'k');
    expectReplayOf(replay, first);
    expect(replay.text).toBe(first.text);
    expectReplayOf(await send(after, transfer('u1', 'u2', 1), 'refused'), refused);
    await expectBalances(after, [750, 1250, 1000, 1000]);
  });
});

describe('two servers sharing one database', () => {
  it('make one transfer from one key', async () => {
    const { url } = await createSeededDatabase();
    await withServer(appOn(url), async (a) => {
      await withServer(appOn(url), async (b) => {
        const results = await Promise.all(
          Array.from({ length: 30 }, (_, i) => send(i % 2 ? a : b, transfer('u1', 'u2', 30), 'shared')),
        );
        expect(new Set(results.map((res) => res.status))).toEqual(new Set([201]));
        expect(new Set(results.map((res) => res.text)).size).toBe(1);
        await expectBalances(a, [970, 1030, 1000, 1000]);
      });
    });
  });

  it('never overspend an account', async () => {
    const { url } = await createSeededDatabase();
    await withServer(appOn(url), async (a) => {
      await withServer(appOn(url), async (b) => {
        const results = await Promise.all(
          Array.from({ length: 30 }, (_, i) => send(i % 2 ? a : b, transfer('u1', i % 3 ? 'u2' : 'u3', 300))),
        );
        expect(results.filter((res) => res.status === 201)).toHaveLength(3);
        expect(results.filter((res) => res.status === 422)).toHaveLength(27);
        const users = await getUsers(a);
        expectInvariant(users);
        expect(users[0]?.balance).toBe(100);
      });
    });
  });

  it('do not deadlock on transfers in opposite directions', async () => {
    const { url } = await createSeededDatabase();
    await withServer(appOn(url), async (a) => {
      await withServer(appOn(url), async (b) => {
        const results = await Promise.all(
          Array.from({ length: 60 }, (_, i) => send(i % 2 ? a : b, i % 2 ? transfer('u1', 'u2', 1) : transfer('u2', 'u1', 1))),
        );
        expect(new Set(results.map((res) => res.status))).toEqual(new Set([201]));
        await expectUntouched(a);
      });
    });
  });
});

describe('when something fails', () => {
  it('undoes a transfer that breaks halfway, and lets the key be used again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pool } = await createSeededDatabase();
    const app = createWalletApp({ pool, transfersPerMinute });
    // Runs after both balances have been changed.
    await pool.query('ALTER TABLE transfers ADD CONSTRAINT broken CHECK (false) NOT VALID');
    expectError(await send(app, transfer('u1', 'u2', 10), 'k'), 500, 'INTERNAL_ERROR');
    await expectUntouched(app);

    await pool.query('ALTER TABLE transfers DROP CONSTRAINT broken');
    const retried = await send(app, transfer('u1', 'u2', 10), 'k');
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotency-replayed']).toBeUndefined();
    await expectBalances(app, [990, 1010, 1000, 1000]);
  });

  it('answers 503 while the database is unreachable, and stays healthy itself', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = appOn('postgres://nobody:secret-password@127.0.0.1:1/none');
    const answers = [
      await request(app).get('/api/users'),
      await request(app).get('/api/users/u1/transactions'),
      await send(app, transfer('u1', 'u2', 10)),
    ];
    for (const answer of answers) {
      expectError(answer, 503, 'SERVICE_UNAVAILABLE');
      expect(answer.text).not.toMatch(/ECONNREFUSED|secret-password|127\.0\.0\.1/);
    }
    expect((await request(app).get('/api/health')).status).toBe(200);
    // One line per failed request, with the reason but not the password.
    expect(log.mock.calls).toEqual(answers.map(() => [expect.stringMatching(/^Database unavailable: .*ECONNREFUSED.*$/)]));
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-password');
  });

  it('recovers after the database drops every connection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { url, pool: admin } = await createSeededDatabase();
    const pool = openPool(url);
    const app = createWalletApp({ pool, transfersPerMinute });
    const { rows } = await pool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    await admin.query('SELECT pg_terminate_backend($1)', [rows[0]!.pid]);
    await vi.waitFor(async () => expect((await send(app, transfer('u1', 'u2', 10), 'k')).status).toBe(201));
    await expectBalances(app, [990, 1010, 1000, 1000]);
  });
});

describe('rules kept by the database itself', () => {
  it.each([
    ['a negative balance', "UPDATE accounts SET balance_paise = -1 WHERE id = 'u1'"],
    [
      'a transfer to oneself',
      "INSERT INTO transfers (id, from_user_id, to_user_id, amount_paise, created_at) VALUES (gen_random_uuid(), 'u1', 'u1', 1, now())",
    ],
    [
      'a transfer of nothing',
      "INSERT INTO transfers (id, from_user_id, to_user_id, amount_paise, created_at) VALUES (gen_random_uuid(), 'u1', 'u2', 0, now())",
    ],
  ])('refuses %s', async (_label, sql) => {
    const { pool } = await createSeededDatabase();
    await expect(pool.query(sql)).rejects.toMatchObject({ code: '23514' });
  });
});

describe('input that Postgres cannot store', () => {
  it('treats ids with a NUL character as unknown users', async () => {
    const { pool } = await createSeededDatabase();
    const app = createWalletApp({ pool, transfersPerMinute });
    expectError(await send(app, transfer('u1', 'u2\u0000', 10)), 404, 'USER_NOT_FOUND');
    expectError(await request(app).get('/api/users/u1%00/transactions'), 404, 'USER_NOT_FOUND');
  });

  it('accepts a very long key', async () => {
    const { pool } = await createSeededDatabase();
    const app = createWalletApp({ pool, transfersPerMinute });
    const key = Array.from({ length: 1000 }, (_, i) => i * 7919).join('-');
    const first = await send(app, transfer('u1', 'u2', 10), key);
    expect(first.status).toBe(201);
    expectReplayOf(await send(app, transfer('u1', 'u2', 10), key), first);
    expect((await send(app, transfer('u1', 'u2', 10), `${key}x`)).headers['idempotency-replayed']).toBeUndefined();
  });
});

describe('migrations and reset', () => {
  it('can be run by several servers at once', async () => {
    const { url, pool } = await createSeededDatabase();
    await pool.query('DROP TABLE transfers, idempotency_keys, accounts, schema_migrations');
    await Promise.all([migrate(openPool(url)), migrate(openPool(url)), migrate(openPool(url))]);
    await expectUntouched(appOn(url));
  });

  it('resets balances, history and keys', async () => {
    const { pool } = await createSeededDatabase();
    const app = createWalletApp({ pool, transfersPerMinute });
    await send(app, transfer('u1', 'u2', 250), 'k');
    await resetWallet(pool);
    await expectUntouched(app);
    expect(await getHistory(app, 'u1')).toEqual([]);
    expect((await send(app, transfer('u1', 'u2', 10), 'k')).headers['idempotency-replayed']).toBeUndefined();
  });
});
