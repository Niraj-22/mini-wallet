import { setTimeout as delay } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { API_ROUTES, WALLET_CHANGED_EVENT } from '@shared/contracts';
import { createTestApp } from '../support/walletApp.ts';
import { send, transfer, withServer } from './support';

/** Opens the event stream and counts `changed` events until `use` finishes. */
async function withEvents(url: string, use: (changes: () => number) => Promise<void>) {
  const abort = new AbortController();
  const res = await fetch(url + API_ROUTES.events, { signal: abort.signal });
  let received = '';
  const reading = (async () => {
    const decoder = new TextDecoder();
    for await (const chunk of res.body!) received += decoder.decode(chunk, { stream: true });
  })().catch((error: unknown) => {
    if (!abort.signal.aborted) throw error;
  });
  try {
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    // An event only counts once its closing blank line has arrived.
    await use(
      () =>
        received
          .split(/\r?\n\r?\n/)
          .slice(0, -1)
          .filter((block) => block.split(/\r?\n/).includes(`event: ${WALLET_CHANGED_EVENT}`) && /^data:/m.test(block))
          .length,
    );
  } finally {
    abort.abort();
    await reading;
  }
}

/** Waits for the count to be reached, then checks that nothing more follows. */
async function expectChanges(changes: () => number, count: number) {
  await vi.waitFor(() => expect(changes()).toBeGreaterThanOrEqual(count), { timeout: 2000, interval: 10 });
  await delay(100);
  expect(changes()).toBe(count);
}

describe('GET /api/events', () => {
  it('sends one changed event per successful transfer, to every listener', async () => {
    await withServer(await createTestApp(), async (url) => {
      await withEvents(url, async (first) => {
        await withEvents(url, async (second) => {
          expect((await send(url, transfer('u1', 'u2', 10))).status).toBe(201);
          await expectChanges(first, 1);
          await expectChanges(second, 1);
          expect((await send(url, transfer('u2', 'u1', 10))).status).toBe(201);
          await expectChanges(first, 2);
        });
      });
    });
  });

  it('sends nothing after a failure or a replay', async () => {
    await withServer(await createTestApp(), async (url) => {
      await withEvents(url, async (changes) => {
        expect((await send(url, transfer('u1', 'u2', 10), 'k')).status).toBe(201);
        await expectChanges(changes, 1);

        expect((await send(url, transfer('u1', 'u2', 10), 'k')).headers['idempotency-replayed']).toBe('true');
        expect((await send(url, transfer('u1', 'u2', 5000))).status).toBe(422);
        expect((await send(url, transfer('u1', 'u2', 0))).status).toBe(400);
        expect((await send(url, transfer('u1', 'u9', 10))).status).toBe(404);
        await expectChanges(changes, 1);
      });
    });
  });

  it('keeps working after a listener disconnects', async () => {
    await withServer(await createTestApp(), async (url) => {
      await withEvents(url, async () => {});
      await withEvents(url, async (changes) => {
        expect((await send(url, transfer('u1', 'u2', 10))).status).toBe(201);
        await expectChanges(changes, 1);
      });
    });
  });
});
