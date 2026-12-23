import express, { Router, type RequestHandler } from 'express';
import { IDEMPOTENCY_KEY_HEADER, IDEMPOTENCY_REPLAYED_HEADER } from '../../../../shared/contracts.ts';
import type { IdempotentExecutor } from '../../application/idempotentExecutor.ts';
import type { TransferCommand, TransferMoney } from '../../application/transferMoney.ts';
import { HttpError, toErrorResponse } from '../errorMapper.ts';
import { presentTransfer } from '../presenters.ts';

/** The body is kept as text, so a replay is identical to the first response. */
export interface StoredResponse {
  readonly status: number;
  readonly body: string;
}

const parseJson = express.json({ limit: '10kb' });

export function transfersRouter(transferMoney: TransferMoney, idempotent: IdempotentExecutor<StoredResponse>): Router {
  const router = Router();

  router.post('/', requireIdempotencyKey, readBody, (req, res) => {
    // Atomic: everything from the key lookup to storing the response is synchronous.
    const { result, replayed } = idempotent.execute(res.locals.idempotencyKey, () =>
      respondTo(() => {
        if (res.locals.bodyError) throw res.locals.bodyError;
        return transferMoney.execute(parseCommand(req.body));
      }),
    );
    if (replayed) res.set(IDEMPOTENCY_REPLAYED_HEADER, 'true');
    res.status(result.status).type('json').send(result.body);
  });

  return router;
}

const requireIdempotencyKey: RequestHandler = (req, res, next) => {
  const key = req.get(IDEMPOTENCY_KEY_HEADER)?.trim();
  if (!key) {
    throw new HttpError(400, 'MISSING_IDEMPOTENCY_KEY', `The ${IDEMPOTENCY_KEY_HEADER} header is required.`);
  }
  res.locals.idempotencyKey = key;
  next();
};

/** Holds back body errors, because a known key must replay its response even when the new body is unreadable. */
const readBody: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error?: unknown) => {
    if (isAborted(error)) {
      // The client never finished sending, so this must not count as the key's first request.
      next(error);
      return;
    }
    res.locals.bodyError = error;
    next();
  });
};

/** Turns expected failures into final responses. Unexpected ones are rethrown, so the key stays unused. */
function respondTo(transfer: () => ReturnType<TransferMoney['execute']>): StoredResponse {
  try {
    return { status: 201, body: JSON.stringify(presentTransfer(transfer())) };
  } catch (error) {
    const { status, body } = toErrorResponse(error);
    if (status >= 500) throw error;
    return { status, body: JSON.stringify(body) };
  }
}

function parseCommand(body: unknown): TransferCommand {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const { fromUserId, toUserId, amount } = body as Record<string, unknown>;
    if (typeof fromUserId === 'string' && typeof toUserId === 'string') return { fromUserId, toUserId, amount };
  }
  throw new HttpError(400, 'INVALID_REQUEST', 'Send a JSON object with fromUserId, toUserId and amount.');
}

function isAborted(error: unknown): boolean {
  return error instanceof Error && 'type' in error && error.type === 'request.aborted';
}
