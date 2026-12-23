import type { IdempotencyStore } from '../application/ports.ts';

export class InMemoryIdempotencyStore<Result> implements IdempotencyStore<Result> {
  private readonly results = new Map<string, Result>();

  find(key: string): Result | undefined {
    return this.results.get(key);
  }

  save(key: string, result: Result): void {
    this.results.set(key, result);
  }
}
