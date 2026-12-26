import express, { Router, type RequestHandler } from 'express';
import { IDEMPOTENCY_KEY_HEADER, IDEMPOTENCY_REPLAYED_HEADER } from '../../../../shared/contracts.ts';
import type { IdempotentExecutor } from '../../application/idempotentExecutor.ts';
import type { StoredResponse, WalletTransaction } from '../../application/ports.ts';
import type { TransferCommand, TransferMoney } from '../../application/transferMoney.ts';
import { HttpError, toErrorResponse } from '../errorMapper.ts';
import { presentTransfer } from '../presenters.ts';

const parseJson = express.json({ limit: '10kb' });

export function transfersRouter(transferMoney: TransferMoney, idempotent: IdempotentExecutor): Router {
  const router = Router();

  router.post('/', requireIdempotencyKey, readBody, async (req, res) => {
    const { response, replayed } = await idempotent.execute(res.locals.idempotencyKey, (transaction) =>
      respondTo(transaction, req.body, res.locals.bodyError),
    );
    if (replayed) res.set(IDEMPOTENCY_REPLAYED_HEADER, 'true');
    res.status(response.status).type('json').send(response.body);
  });

  /** Turns expected failures into final responses. Unexpected ones are rethrown, so the key stays unused. */
  async function respondTo(
    transaction: WalletTransaction,
    body: unknown,
    bodyError: unknown,
  ): Promise<StoredResponse> {
    try {
      if (bodyError) throw bodyError;
      const transfer = await transferMoney.execute(transaction, parseCommand(body));
      return { status: 201, body: JSON.stringify(presentTransfer(transfer)) };
    } catch (error) {
      const { status, body: errorBody } = toErrorResponse(error);
      if (status >= 500) throw error;
      return { status, body: JSON.stringify(errorBody) };
    }
  }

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
