import type pg from 'pg';
import { StorageUnavailableError } from './application/ports.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';
import { createPool } from './infrastructure/postgres/database.ts';
import { migrate } from './infrastructure/postgres/migrate.ts';

/** Runs a command on an up-to-date database. Problems the operator can fix are reported in one line. */
export async function runCommand(command: (pool: pg.Pool, config: Config) => Promise<void> | void): Promise<void> {
  let pool: pg.Pool | undefined;
  try {
    const config = loadConfig();
    pool = createPool(config.databaseUrl);
    await migrate(pool);
    await command(pool, config);
  } catch (error) {
    const expected = error instanceof ConfigError || error instanceof StorageUnavailableError;
    console.error(expected ? error.message : error);
    process.exitCode = 1;
    await pool?.end();
  }
}
