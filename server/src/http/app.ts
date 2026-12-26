import express, { type Express, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { IdempotentExecutor } from '../application/idempotentExecutor.ts';
import type { ListTransactions } from '../application/listTransactions.ts';
import type { ListUsers } from '../application/listUsers.ts';
import type { WalletEvents } from '../application/ports.ts';
import type { TransferMoney } from '../application/transferMoney.ts';
import { handleErrors, HttpError, notFound } from './errorMapper.ts';
import { transfersRouter } from './routes/transfers.ts';
import { usersRouter } from './routes/users.ts';
import { streamWalletEvents } from './sse.ts';

interface HttpAppDeps {
  listUsers: ListUsers;
  listTransactions: ListTransactions;
  transferMoney: TransferMoney;
  idempotent: IdempotentExecutor;
  events: WalletEvents;
  clientDir?: string;
  transfersPerMinute: number;
  trustedProxies: number;
}

export function createHttpApp(deps: HttpAppDeps): Express {
  const app = express();
  app.set('etag', false);
  app.set('trust proxy', deps.trustedProxies);

  app.use(securityHeaders, rejectMalformedPath);

  app.use('/api', forbidCaching);
  // Leaves the database out: restarting this server would not fix it, and frequent checks would keep it awake.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/users', usersRouter(deps.listUsers, deps.listTransactions));
  app.use('/api/transfers', limitTransfers(deps.transfersPerMinute), transfersRouter(deps.transferMoney, deps.idempotent));
  app.get('/api/events', streamWalletEvents(deps.events));
  app.use('/api', notFound);

  if (deps.clientDir !== undefined) {
    const root = deps.clientDir;
    app.use(express.static(root));
    app.use('/assets', notFound);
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

const limitTransfers = (perMinute: number): RequestHandler =>
  rateLimit({
    windowMs: 60_000,
    limit: perMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, 'TOO_MANY_REQUESTS', 'Too many transfers. Try again in a minute.')),
  });
