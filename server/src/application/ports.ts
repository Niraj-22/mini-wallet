import type { Transfer } from '../domain/transfer.ts';
import type { User } from '../domain/user.ts';

export interface WalletReader {
  listUsers(): Promise<User[]>;
  findUser(id: string): Promise<User | undefined>;
  /** Newest first, by insertion order. */
  listTransfers(userId: string): Promise<Transfer[]>;
}

/** The final answer to a request, kept as text so that a replay is identical. */
export interface StoredResponse {
  readonly status: number;
  readonly body: string;
}

/** Work that is saved completely or not at all. */
export interface WalletTransaction {
  /**
   * Returns undefined if the key is new, and reserves it until the transaction ends.
   * If another transaction holds the key, waits for it to finish.
   */
  claimKey(key: string): Promise<StoredResponse | undefined>;
  completeKey(key: string, response: StoredResponse): Promise<void>;
  /** Finds users and stops other transactions from changing them until this one ends. */
  lockUsers(...ids: string[]): Promise<User[]>;
  saveBalances(...users: User[]): Promise<void>;
  addTransfer(transfer: Transfer): Promise<void>;
  /** Runs once the work is saved, and never if it is undone. */
  afterCommit(action: () => void): void;
}

export interface UnitOfWork {
  run<T>(work: (transaction: WalletTransaction) => Promise<T>): Promise<T>;
}

export interface WalletEvents {
  /** Never throws: a failing listener must not affect a completed transfer. */
  publish(): void;
  /** Returns a function that unsubscribes. */
  subscribe(listener: () => void): () => void;
}

/** The database cannot answer right now. Trying again later may work. */
export class StorageUnavailableError extends Error {
  override readonly name = 'StorageUnavailableError';
}
