import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createWalletApp } from './createWalletApp.ts';

const port = Number(process.env.PORT || 3000);
const builtClient = fileURLToPath(new URL('../../dist/client', import.meta.url));
const clientDir = existsSync(builtClient) ? builtClient : undefined;

const server = createWalletApp({ clientDir }).listen(port, (error) => {
  if (error) throw error;
  console.log(`Wallet running at http://localhost:${port}${clientDir ? '' : ' (API only: no client build found)'}`);
});

function shutDown() {
  server.close(() => process.exit(0));
  // Event streams never end by themselves and would keep the server open.
  server.closeAllConnections();
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
