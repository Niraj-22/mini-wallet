import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { IdempotentExecutor } from './application/idempotentExecutor.ts';
import { ListTransactions } from './application/listTransactions.ts';
import { ListUsers } from './application/listUsers.ts';
import { TransferMoney } from './application/transferMoney.ts';
import { createHttpApp } from './http/app.ts';
import type { StoredResponse } from './http/routes/transfers.ts';
import { InMemoryEventBus } from './infrastructure/eventBus.ts';
import { InMemoryAccountStore } from './infrastructure/inMemoryAccountStore.ts';
import { InMemoryIdempotencyStore } from './infrastructure/inMemoryIdempotencyStore.ts';
import { InMemoryTransferStore } from './infrastructure/inMemoryTransferStore.ts';
import { seedUsers } from './infrastructure/seed.ts';

export interface WalletAppOptions {
  /** Folder holding the built client. When omitted, only the API is served. */
  clientDir?: string;
}

/** Builds an independent wallet with freshly seeded balances. */
export function createWalletApp({ clientDir }: WalletAppOptions = {}): Express {
  const accounts = new InMemoryAccountStore(seedUsers());
  const transfers = new InMemoryTransferStore();
  const events = new InMemoryEventBus();

  return createHttpApp({
    listUsers: new ListUsers(accounts),
    listTransactions: new ListTransactions(accounts, transfers),
    transferMoney: new TransferMoney({ accounts, transfers, events, createId: randomUUID, now: () => new Date() }),
    idempotent: new IdempotentExecutor(new InMemoryIdempotencyStore<StoredResponse>()),
    events,
    clientDir,
  });
}
