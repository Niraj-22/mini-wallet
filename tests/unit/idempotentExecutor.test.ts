import { describe, expect, it, vi } from 'vitest';
import { IdempotentExecutor } from '../../server/src/application/idempotentExecutor.ts';
import { InMemoryIdempotencyStore } from '../../server/src/infrastructure/inMemoryIdempotencyStore.ts';

const createExecutor = () => new IdempotentExecutor(new InMemoryIdempotencyStore<string>());

describe('IdempotentExecutor', () => {
  it('runs once per key and replays the first result', () => {
    const executor = createExecutor();
    const second = vi.fn(() => 'second');

    expect(executor.execute('k', () => 'first')).toEqual({ result: 'first', replayed: false });
    expect(executor.execute('k', second)).toEqual({ result: 'first', replayed: true });
    expect(second).not.toHaveBeenCalled();
  });

  it('keeps keys apart, including ones named like object internals', () => {
    const executor = createExecutor();
    executor.execute('a', () => 'a');
    expect(executor.execute('__proto__', () => 'b')).toEqual({ result: 'b', replayed: false });
  });

  it('forgets a key whose operation threw', () => {
    const executor = createExecutor();
    expect(() =>
      executor.execute('k', () => {
        throw new Error('bug');
      }),
    ).toThrow('bug');
    expect(executor.execute('k', () => 'ok')).toEqual({ result: 'ok', replayed: false });
  });
});
