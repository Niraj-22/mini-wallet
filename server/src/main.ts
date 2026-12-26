import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createWalletApp } from './createWalletApp.ts';
import { runCommand } from './runCommand.ts';

const builtClient = fileURLToPath(new URL('../../dist/client', import.meta.url));

await runCommand((pool, { port, trustedProxies }) => {
  const clientDir = existsSync(builtClient) ? builtClient : undefined;

  const server = createWalletApp({ pool, clientDir, trustedProxies }).listen(port, (error) => {
    if (error) throw error;
    console.log(`Wallet running at http://localhost:${port}${clientDir ? '' : ' (API only: no client build found)'}`);
  });

  const shutDown = () => {
    server.close(() => void pool.end().finally(() => process.exit(0)));
    server.closeIdleConnections();
    // Event streams never end by themselves. Transfers in progress get a moment to finish.
    setTimeout(() => server.closeAllConnections(), 1_000).unref();
  };
  process.once('SIGINT', shutDown);
  process.once('SIGTERM', shutDown);
});
