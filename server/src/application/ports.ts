import type { Transfer } from '../domain/transfer.ts';
import type { User } from '../domain/user.ts';

/*
 * These interfaces are synchronous on purpose. With no await between checking and
 * changing balances, no other request can run in between, so transfers need no locks.
 */

export interface AccountStore {
  list(): User[];
  find(id: string): User | undefined;
  save(...users: User[]): void;
}

export interface TransferStore {
  add(transfer: Transfer): void;
  /** Newest first, by insertion order. */
  listByUser(userId: string): Transfer[];
}

export interface IdempotencyStore<Result> {
  find(key: string): Result | undefined;
  save(key: string, result: Result): void;
}

export interface WalletEvents {
  /** Never throws: a failing listener must not affect a completed transfer. */
  publish(): void;
  /** Returns a function that unsubscribes. */
  subscribe(listener: () => void): () => void;
}
