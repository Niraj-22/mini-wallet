import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from '../support/walletApp';
import { expectBalances, expectError, send, transfer } from './support';

describe('GET /api/health', () => {
  it('says the server is up', async () => {
    const res = await request(await createTestApp()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('transfer rate limit', () => {
  it('answers 429 without using up the key or limiting reads', async () => {
    const app = await createTestApp({ transfersPerMinute: 2 });
    expect((await send(app, transfer('u1', 'u2', 10))).status).toBe(201);
    expect((await send(app, transfer('u1', 'u2', 10))).status).toBe(201);
    const limited = await send(app, transfer('u1', 'u2', 10), 'limited');
    expectError(limited, 429, 'TOO_MANY_REQUESTS');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    await expectBalances(app, [980, 1020, 1000, 1000]);
  });
});

describe('client files', () => {
  it('gives 404 for a missing asset instead of the page', async () => {
    const clientDir = await mkdtemp(join(tmpdir(), 'wallet-client-'));
    try {
      await writeFile(join(clientDir, 'index.html'), '<title>Wallet</title>');
      const app = await createTestApp({ clientDir });
      expectError(await request(app).get('/assets/old-build.js'), 404, 'NOT_FOUND');
    } finally {
      await rm(clientDir, { recursive: true, force: true });
    }
  });
});
