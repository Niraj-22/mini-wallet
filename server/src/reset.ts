import { loadConfig } from './config.ts';
import { createPool } from './infrastructure/postgres/database.ts';
import { migrate } from './infrastructure/postgres/migrate.ts';
import { resetWallet } from './infrastructure/postgres/resetWallet.ts';

const { databaseUrl } = loadConfig();
const pool = createPool(databaseUrl);
await migrate(pool);
await resetWallet(pool);
await pool.end();
console.log(`Everyone is back to ₹1,000.00 in the database at ${new URL(databaseUrl).host}.`);
