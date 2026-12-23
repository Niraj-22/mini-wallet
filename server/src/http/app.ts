import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import type { IdempotentExecutor } from '../application/idempotentExecutor.ts';
import type { ListTransactions } from '../application/listTransactions.ts';
import type { ListUsers } from '../application/listUsers.ts';
import type { WalletEvents } from '../application/ports.ts';
import type { TransferMoney } from '../application/transferMoney.ts';
import { handleErrors, HttpError, notFound } from './errorMapper.ts';
import { type StoredResponse, transfersRouter } from './routes/transfers.ts';
import { usersRouter } from './routes/users.ts';
import { streamWalletEvents } from './sse.ts';

interface HttpAppDeps {
  listUsers: ListUsers;
  listTransactions: ListTransactions;
  transferMoney: TransferMoney;
  idempotent: IdempotentExecutor<StoredResponse>;
  events: WalletEvents;
  clientDir?: string;
}

export function createHttpApp(deps: HttpAppDeps): Express {
  const app = express();
  app.set('etag', false);

  app.use(securityHeaders, rejectMalformedPath);

  app.use('/api', forbidCaching);
  app.use('/api/users', usersRouter(deps.listUsers, deps.listTransactions));
  app.use('/api/transfers', transfersRouter(deps.transferMoney, deps.idempotent));
  app.get('/api/events', streamWalletEvents(deps.events));
  app.use('/api', notFound);

  if (deps.clientDir !== undefined) {
    const root = deps.clientDir;
    app.use(express.static(root));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root }));
  }

  app.use(notFound);
  app.use(handleErrors);
  return app;
}

/** The app is served over plain http, so nothing may tell the browser to switch to https. */
const securityHeaders = helmet({
  contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  strictTransportSecurity: false,
});

const rejectMalformedPath: RequestHandler = (req, _res, next) => {
  try {
    decodeURIComponent(req.path);
  } catch {
    throw new HttpError(400, 'INVALID_REQUEST', 'The address is not valid.');
  }
  next();
};

const forbidCaching: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};
