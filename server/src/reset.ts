import { resetWallet } from './infrastructure/postgres/resetWallet.ts';
import { runCommand } from './runCommand.ts';

await runCommand(async (pool, { databaseUrl }) => {
  await resetWallet(pool);
  await pool.end();
  console.log(`Everyone is back to ₹1,000.00 in the database at ${new URL(databaseUrl).host}.`);
});
