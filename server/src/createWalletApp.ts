import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type pg from 'pg';
import { IdempotentExecutor } from './application/idempotentExecutor.ts';
import { ListTransactions } from './application/listTransactions.ts';
import { ListUsers } from './application/listUsers.ts';
import { TransferMoney } from './application/transferMoney.ts';
import { createHttpApp } from './http/app.ts';
import { InMemoryEventBus } from './infrastructure/eventBus.ts';
import { PostgresWallet } from './infrastructure/postgres/postgresWallet.ts';

export interface WalletAppOptions {
  /** Connects to a migrated database. */
  pool: pg.Pool;
  /** Folder holding the built client. When omitted, only the API is served. */
  clientDir?: string;
  /** Per client address. */
  transfersPerMinute?: number;
  /** How many reverse proxies stand in front, so that client addresses can be read. */
  trustedProxies?: number;
}

export function createWalletApp({
  pool,
  clientDir,
  transfersPerMinute = 120,
  trustedProxies = 0,
}: WalletAppOptions): Express {
  const wallet = new PostgresWallet(pool);
  const events = new InMemoryEventBus();

  return createHttpApp({
    listUsers: new ListUsers(wallet),
    listTransactions: new ListTransactions(wallet),
    transferMoney: new TransferMoney({ events, createId: randomUUID, now: () => new Date() }),
    idempotent: new IdempotentExecutor(wallet),
    events,
    clientDir,
    transfersPerMinute,
    trustedProxies,
  });
}
