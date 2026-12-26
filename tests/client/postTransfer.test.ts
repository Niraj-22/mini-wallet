import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { postTransfer } from '../../client/src/api/client';
import { apiError, json } from './support/fakeBackend';

const request = { fromUserId: 'u1', toUserId: 'u2', amount: 250 };
const transfer = { ...request, id: 't1', createdAt: '2026-01-01T00:00:00.000Z' };
const fetchMock = vi.fn<typeof fetch>();
const post = () => postTransfer({ key: 'key-1', request });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('postTransfer', () => {
  it('sends the key and body, and reports a 201 as sent', async () => {
    fetchMock.mockResolvedValue(json(transfer, 201));
    expect(await post()).toEqual({ kind: 'sent', transfer });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/transfers');
    expect(new Headers(init!.headers).get('Idempotency-Key')).toBe('key-1');
    expect(JSON.parse(String(init!.body))).toEqual(request);
  });

  it('reports a JSON 4xx as rejected, with the server message', async () => {
    fetchMock.mockResolvedValue(apiError(422, 'INSUFFICIENT_BALANCE', 'Not enough money'));
    expect(await post()).toEqual({ kind: 'rejected', message: 'Not enough money' });
  });

  it.each([
    ['a 429, because an earlier try may have gone through', () => apiError(429, 'TOO_MANY_REQUESTS', 'Slow down')],
    ['a 5xx', () => apiError(500, 'INTERNAL_ERROR', 'Oops')],
    ['an unreadable 2xx', () => new Response('<html>', { status: 200 })],
    ['an unreadable 4xx', () => new Response('<html>', { status: 404 })],
    ['a 4xx without our error shape', () => json({ nope: true }, 404)],
  ])('treats %s as unconfirmed', async (_name, reply) => {
    fetchMock.mockResolvedValue(reply());
    expect(await post()).toEqual({ kind: 'unconfirmed' });
  });

  it('treats a network error as unconfirmed', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await post()).toEqual({ kind: 'unconfirmed' });
  });

  it('gives up after 10 seconds without an answer', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const settled = vi.fn();
    void post().then(settled);
    await vi.advanceTimersByTimeAsync(9_900);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(settled).toHaveBeenCalledWith({ kind: 'unconfirmed' });
  });
});
