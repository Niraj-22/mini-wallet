import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../support/walletApp.ts';
import { expectError, expectSafeJson, getHistory, getUsers, send, transfer } from './support';

let app: Express;
beforeEach(async () => {
  app = await createTestApp();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('GET /api/users', () => {
  it('returns the four seeded users', async () => {
    expect(await getUsers(app)).toEqual([
      { id: 'u1', name: 'Asha', balance: 1000 },
      { id: 'u2', name: 'Ravi', balance: 1000 },
      { id: 'u3', name: 'Meena', balance: 1000 },
      { id: 'u4', name: 'Kiran', balance: 1000 },
    ]);
  });

  it('gives each app its own wallet', async () => {
    expect((await send(app, transfer('u1', 'u2', 10))).status).toBe(201);
    expect((await getUsers(await createTestApp()))[0]?.balance).toBe(1000);
  });
});

describe('GET /api/users/:id/transactions', () => {
  it('starts empty', async () => {
    expect(await getHistory(app, 'u1')).toEqual([]);
  });

  it('marks sent and received, newest first, for the people involved only', async () => {
    const first = (await send(app, transfer('u1', 'u2', 250))).body;
    const second = (await send(app, transfer('u2', 'u1', 40.5))).body;
    expect(await getHistory(app, 'u1')).toEqual([
      { ...second, type: 'received' },
      { ...first, type: 'sent' },
    ]);
    expect(await getHistory(app, 'u2')).toEqual([
      { ...second, type: 'sent' },
      { ...first, type: 'received' },
    ]);
    expect(await getHistory(app, 'u3')).toEqual([]);
  });

  it('leaves out rejected transfers', async () => {
    await send(app, transfer('u1', 'u2', 5000));
    await send(app, transfer('u1', 'u2', -1));
    expect(await getHistory(app, 'u1')).toEqual([]);
  });

  it('keeps a stable newest-first order within one millisecond', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01T00:00:00.000Z') });
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) {
      const [from, to] = i % 2 === 0 ? ['u1', 'u2'] : ['u2', 'u1'];
      const res = await send(app, transfer(from!, to!, 1));
      expect(res.body.createdAt).toBe('2026-01-01T00:00:00.000Z');
      ids.unshift(res.body.id);
    }
    for (const user of ['u1', 'u2', 'u1']) {
      expect((await getHistory(app, user)).map((item) => item.id)).toEqual(ids);
    }
  });

  it.each(['u9', '__proto__', 'constructor'])('gives 404 for unknown user %s', async (id) => {
    expectError(await request(app).get(`/api/users/${id}/transactions`), 404, 'USER_NOT_FOUND');
  });
});

describe('unknown routes', () => {
  it.each(['/api', '/api/nope', '/api/users/u1/nope'])('GET %s gives a JSON 404', async (path) => {
    expectError(await request(app).get(path), 404, 'NOT_FOUND');
  });

  it('POST to an unknown path gives a JSON 404', async () => {
    expectError(await request(app).post('/api/nope').send({}), 404, 'NOT_FOUND');
  });

  it('answers a badly encoded URL with a safe JSON error', async () => {
    const res = await request(app).get('/api/users/%E0%A4%A/transactions');
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(res.body).toEqual({ error: { code: expect.any(String), message: expect.any(String) } });
    expectSafeJson(res);
  });

  it('serves the client when given a folder, but never in place of an API 404', async () => {
    const clientDir = await mkdtemp(join(tmpdir(), 'wallet-client-'));
    try {
      await writeFile(join(clientDir, 'index.html'), '<!doctype html><title>Wallet</title>');
      const withClient = await createTestApp({ clientDir });
      const page = await request(withClient).get('/?user=u2').expect(200);
      expect(page.text).toContain('<title>Wallet</title>');
      expectError(await request(withClient).get('/api/nope'), 404, 'NOT_FOUND');
    } finally {
      await rm(clientDir, { recursive: true, force: true });
    }
  });
});
