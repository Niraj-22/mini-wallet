import type { IdempotencyStore } from './ports.ts';

/** Runs an operation at most once per key. The first result is final. */
export class IdempotentExecutor<Result extends NonNullable<unknown>> {
  private readonly store: IdempotencyStore<Result>;

  constructor(store: IdempotencyStore<Result>) {
    this.store = store;
  }

  /** The operation must be synchronous. If it throws, the key is not remembered. */
  execute(key: string, operation: () => Result): { result: Result; replayed: boolean } {
    const remembered = this.store.find(key);
    if (remembered !== undefined) return { result: remembered, replayed: true };

    const result = operation();
    this.store.save(key, result);
    return { result, replayed: false };
  }
}
