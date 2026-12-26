import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.ts';
import { createWalletApp } from './createWalletApp.ts';
import { createPool } from './infrastructure/postgres/database.ts';
import { migrate } from './infrastructure/postgres/migrate.ts';

const { databaseUrl, port, trustedProxies } = loadConfig();
const builtClient = fileURLToPath(new URL('../../dist/client', import.meta.url));
const clientDir = existsSync(builtClient) ? builtClient : undefined;

const pool = createPool(databaseUrl);
await migrate(pool);

const server = createWalletApp({ pool, clientDir, trustedProxies }).listen(port, (error) => {
  if (error) throw error;
  console.log(`Wallet running at http://localhost:${port}${clientDir ? '' : ' (API only: no client build found)'}`);
});

function shutDown() {
  server.close(() => void pool.end().finally(() => process.exit(0)));
  server.closeIdleConnections();
  // Event streams never end by themselves. Transfers in progress get a moment to finish.
  setTimeout(() => server.closeAllConnections(), 1_000).unref();
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
