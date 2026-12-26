import type pg from 'pg';
import { afterEach } from 'vitest';
import { createWalletApp, type WalletAppOptions } from '../../server/src/createWalletApp.ts';
import { createPool } from '../../server/src/infrastructure/postgres/database.ts';
import { migrate } from '../../server/src/infrastructure/postgres/migrate.ts';
import { createTestDatabase } from './database.ts';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** Closed after the test. Several pools on one URL act like several servers. */
export function openPool(url: string): pg.Pool {
  const pool = createPool(url);
  cleanups.push(() => pool.end());
  return pool;
}

/** A migrated, freshly seeded database that is dropped after the test. */
export async function createSeededDatabase() {
  const database = await createTestDatabase();
  cleanups.push(database.drop);
  const pool = openPool(database.url);
  await migrate(pool);
  return { url: database.url, pool };
}

/** A wallet with its own database. Rate limiting is off unless a test asks for it. */
export async function createTestApp(options: Partial<WalletAppOptions> = {}) {
  const { pool } = await createSeededDatabase();
  return createWalletApp({ pool, transfersPerMinute: 1_000_000, ...options });
}
