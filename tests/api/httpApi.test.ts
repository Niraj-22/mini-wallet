import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from '../support/walletApp.ts';

type App = Awaited<ReturnType<typeof createTestApp>>;

const validBody = { fromUserId: 'u1', toUserId: 'u2', amount: 100 };
const send = (app: App, key: string, body: object = validBody) =>
  request(app).post('/api/transfers').set('Idempotency-Key', key).send(body);
const sendRaw = (app: App, key: string, body: string, contentType = 'application/json') =>
  request(app).post('/api/transfers').set('Idempotency-Key', key).set('Content-Type', contentType).send(body);
const balances = async (app: App) =>
  (await request(app).get('/api/users')).body.map((user: { balance: number }) => user.balance);

let app: App;
beforeEach(async () => {
  app = await createTestApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('reading the wallet', () => {
  it('lists the seeded users in rupees and forbids caching', async () => {
    const response = await request(app).get('/api/users').expect(200);
    expect(response.body).toEqual([
      { id: 'u1', name: 'Asha', balance: 1000 },
      { id: 'u2', name: 'Ravi', balance: 1000 },
      { id: 'u3', name: 'Meena', balance: 1000 },
      { id: 'u4', name: 'Kiran', balance: 1000 },
    ]);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('labels each transaction from the listed user\'s side', async () => {
    const { body: transfer } = await send(app, 'k', { ...validBody, amount: 100.1 }).expect(201);
    expect(transfer).toEqual({
      id: expect.any(String), fromUserId: 'u1', toUserId: 'u2', amount: 100.1, createdAt: expect.any(String),
    });
    expect((await request(app).get('/api/users/u1/transactions')).body).toEqual([{ ...transfer, type: 'sent' }]);
    expect((await request(app).get('/api/users/u2/transactions')).body).toEqual([{ ...transfer, type: 'received' }]);
  });

  it('gives 404 for the history of an unknown user', async () => {
    const response = await request(app).get('/api/users/__proto__/transactions').expect(404);
    expect(response.body.error.code).toBe('USER_NOT_FOUND');
  });
});

describe('POST /api/transfers', () => {
  it.each([undefined, '', '   '])('requires a key before looking at the body (key: %j)', async (key) => {
    const pending = request(app).post('/api/transfers').set('Content-Type', 'application/json');
    if (key !== undefined) pending.set('Idempotency-Key', key);
    const response = await pending.send('{broken').expect(400);
    expect(response.body.error.code).toBe('MISSING_IDEMPOTENCY_KEY');
  });

  it.each<[string, string, string?]>([
    ['malformed JSON', '{broken'],
    ['an oversized body', JSON.stringify({ ...validBody, note: 'x'.repeat(11_000) })],
    ['an unsupported charset', JSON.stringify(validBody), 'application/json; charset=nope'],
    ['a non-JSON body', JSON.stringify(validBody), 'text/plain'],
    ['an array', '[]'],
    ['null', 'null'],
    ['an empty body', ''],
    ['a numeric user id', '{"fromUserId":1,"toUserId":"u2","amount":0}'],
  ])('rejects %s as INVALID_REQUEST and remembers it', async (_name, body, contentType) => {
    const first = await sendRaw(app, 'k', body, contentType).expect(400);
    expect(first.body.error.code).toBe('INVALID_REQUEST');

    const replay = await send(app, 'k').expect(400);
    expect(replay.text).toBe(first.text);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(await balances(app)).toEqual([1000, 1000, 1000, 1000]);
  });

  it.each([['an unsupported encoding', 'nope'], ['a corrupt gzip body', 'gzip']])(
    'rejects %s as INVALID_REQUEST',
    async (_name, encoding) => {
      const response = await send(app, 'k').set('Content-Encoding', encoding).expect(400);
      expect(response.body.error.code).toBe('INVALID_REQUEST');
    },
  );

  it('rejects a small gzip body that expands past the limit', async () => {
    const pending = request(app).post('/api/transfers').set('Idempotency-Key', 'k')
      .set('Content-Type', 'application/json').set('Content-Encoding', 'gzip');
    pending.write(gzipSync(JSON.stringify({ ...validBody, note: 'x'.repeat(50_000) })));
    const response = await pending.expect(400);
    expect(response.body.error.code).toBe('INVALID_REQUEST');
  });

  it.each([
    [400, 'INVALID_AMOUNT', { fromUserId: 'x', toUserId: 'x', amount: '100' }],
    [400, 'INVALID_AMOUNT', { fromUserId: 'u1', toUserId: 'u2' }],
    [400, 'SAME_USER', { fromUserId: 'x', toUserId: 'x', amount: 1 }],
    [404, 'USER_NOT_FOUND', { fromUserId: 'u1', toUserId: '__proto__', amount: 1e20 }],
    [422, 'INSUFFICIENT_BALANCE', { fromUserId: 'u1', toUserId: 'u2', amount: 1e20 }],
  ])('answers %d %s and keeps that answer final', async (status, code, body) => {
    const first = await send(app, 'k', body).expect(status);
    expect(first.body.error.code).toBe(code);
    expect(first.headers).not.toHaveProperty('idempotency-replayed');

    const replay = await send(app, 'k').expect(status);
    expect(replay.text).toBe(first.text);
    expect(replay.headers['idempotency-replayed']).toBe('true');
  });

  it('replays the first success, whatever the later body looks like', async () => {
    const first = await send(app, 'k').expect(201);
    const replays = [
      await send(app, 'k'),
      await send(app, 'k', { fromUserId: 'u3', toUserId: 'u4', amount: 5 }),
      await sendRaw(app, 'k', '{broken'),
    ];
    for (const replay of replays) {
      expect(replay.status).toBe(201);
      expect(replay.text).toBe(first.text);
      expect(replay.headers['idempotency-replayed']).toBe('true');
    }
    expect(await balances(app)).toEqual([900, 1100, 1000, 1000]);
  });

  it('hides unexpected failures and lets the key be tried again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Date.prototype, 'toISOString').mockImplementationOnce(() => {
      throw new Error('secret detail');
    });
    const failed = await send(app, 'k').expect(500);
    expect(failed.body.error.code).toBe('INTERNAL_ERROR');
    expect(failed.text).not.toContain('secret');
    expect(await balances(app)).toEqual([1000, 1000, 1000, 1000]);

    const retried = await send(app, 'k').expect(201);
    expect(retried.headers).not.toHaveProperty('idempotency-replayed');
  });
});

describe('unknown and malformed URLs', () => {
  it.each(['/api/nope', '/api', '/nope'])('gives a JSON 404 for %s', async (path) => {
    const response = await request(app).get(path).expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('gives a JSON 400 for broken percent-encoding', async () => {
    const response = await request(app).get('/api/users/%E0%A4%A/transactions').expect(400);
    expect(response.body.error.code).toBe('INVALID_REQUEST');
  });
});

describe('security headers', () => {
  it('works over plain http on localhost', async () => {
    const { headers } = await request(app).get('/api/users');
    expect(headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(headers['content-security-policy']).toContain("style-src 'self' https: 'unsafe-inline'");
    expect(headers).not.toHaveProperty('strict-transport-security');
    expect(headers).not.toHaveProperty('x-powered-by');
  });
});

describe('serving the client', () => {
  let clientDir: string;
  beforeAll(async () => {
    clientDir = await mkdtemp(join(tmpdir(), 'wallet-client-'));
    await writeFile(join(clientDir, 'index.html'), '<h1>Wallet</h1>');
    await writeFile(join(clientDir, 'app.js'), 'let a;');
  });
  afterAll(() => rm(clientDir, { recursive: true }));

  it('serves files, falls back to index.html and leaves /api alone', async () => {
    app = await createTestApp({ clientDir });
    expect((await request(app).get('/app.js').expect(200)).headers['content-type']).toContain('javascript');
    expect((await request(app).get('/?user=u2').expect(200)).text).toContain('Wallet');
    expect((await request(app).get('/some/page').expect(200)).text).toContain('Wallet');
    expect((await request(app).get('/api/nope').expect(404)).body.error.code).toBe('NOT_FOUND');
    expect((await request(app).post('/some/page').expect(404)).body.error.code).toBe('NOT_FOUND');
    expect((await request(app).get('/%zz').expect(400)).body.error.code).toBe('INVALID_REQUEST');
  });
});

describe('over a real connection', () => {
  const server = createServer((req, res) => app(req, res));
  let base: string;
  beforeAll(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('streams one changed event per successful transfer, and none for failures or replays', async () => {
    const controller = new AbortController();
    const stream = await fetch(`${base}/api/events`, { signal: controller.signal });
    expect(stream.headers.get('content-type')).toContain('text/event-stream');
    let received = '';
    const reading = (async () => {
      for await (const chunk of stream.body!) received += Buffer.from(chunk).toString();
    })().catch(() => {});

    await send(app, 'bad', { ...validBody, amount: 0 }).expect(400);
    await send(app, 'one').expect(201);
    await send(app, 'one').expect(201);
    await send(app, 'two').expect(201);

    const countEvents = () => received.match(/^event: changed\ndata: .+\n\n/gm)?.length ?? 0;
    await vi.waitFor(() => expect(countEvents()).toBe(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(countEvents()).toBe(2);

    controller.abort();
    await reading;
    await send(app, 'after-disconnect').expect(201);
  });

  it('sends heartbeats, and clears the timer when the client leaves', async () => {
    const started = vi.spyOn(globalThis, 'setInterval');
    const cleared = vi.spyOn(globalThis, 'clearInterval');
    const controller = new AbortController();
    const stream = await fetch(`${base}/api/events`, { signal: controller.signal });
    const index = started.mock.calls.findIndex(([, delay]) => delay === 15_000);
    expect(index).toBeGreaterThanOrEqual(0);

    const reader = stream.body!.getReader();
    (started.mock.calls[index]![0] as () => void)();
    let received = '';
    while (!/^:.*\n\n/m.test(received)) received += Buffer.from((await reader.read()).value!).toString();

    controller.abort();
    await vi.waitFor(() => expect(cleared).toHaveBeenCalledWith(started.mock.results[index]!.value));
  });

  it('does not use up a key when the upload is cut off', async () => {
    const upload = httpRequest(`${base}/api/transfers`, {
      method: 'POST',
      headers: { 'Idempotency-Key': 'cut', 'Content-Type': 'application/json', 'Content-Length': 500 },
    });
    upload.on('error', () => {});
    const arrived = once(server, 'request');
    upload.write('{"fromUserId":');
    const [incoming] = await arrived;
    const closed = new Promise((resolve) => incoming.on('close', resolve));
    upload.destroy();
    await closed;

    const retried = await send(app, 'cut').expect(201);
    expect(retried.headers).not.toHaveProperty('idempotency-replayed');
  });
});
