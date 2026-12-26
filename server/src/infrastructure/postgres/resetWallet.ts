import type pg from 'pg';
import { inTransaction, query } from './database.ts';

const OPENING_BALANCE_PAISE = 100_000;

/** Puts everyone back to ₹1,000.00 and forgets all transfers and keys. */
export async function resetWallet(pool: pg.Pool): Promise<void> {
  await inTransaction(pool, async (client) => {
    await query(client, 'TRUNCATE transfers, idempotency_keys');
    await query(client, 'UPDATE accounts SET balance_paise = $1', [OPENING_BALANCE_PAISE]);
  });
}
