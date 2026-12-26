import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';
import { inTransaction, query } from './database.ts';

const MIGRATIONS = new URL('./migrations/', import.meta.url);

/** Applies the migrations that this database has not seen, in file name order. */
export async function migrate(pool: pg.Pool): Promise<void> {
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith('.sql')).sort();
  await inTransaction(pool, async (client) => {
    // Servers that start at the same time take turns.
    await query(client, "SELECT pg_advisory_xact_lock(hashtext('wallet-migrations:' || current_schema()))");
    await query(client, "SET LOCAL client_min_messages = 'warning'");
    await query(client, 'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const applied = await query<{ name: string }>(client, 'SELECT name FROM schema_migrations');
    for (const name of files) {
      if (applied.some((migration) => migration.name === name)) continue;
      await query(client, await readFile(new URL(name, MIGRATIONS), 'utf8'));
      await query(client, 'INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
  });
}
